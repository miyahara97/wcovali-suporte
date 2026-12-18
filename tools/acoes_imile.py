"""Executor das acoes do site no iMile (GitHub Actions). Porte da extensao IMILE & WCOVALI.

Pedido (JSON em PEDIDO no agendamento; no botao do site, lido do arquivo do evento para nao aparecer no log):
  {"acao": "atribuir", "overrides": {chave: motorista}}       forecast do dia -> assignNew por motorista
  {"acao": "trocar", "chaves": [chave...], "motorista": nome}   pacotes ja atribuidos dos sellers -> novo motorista
  {"acao": "desatribuir"}                                       tudo em Pickup In-Transit dos ultimos 21 dias
  {"acao": "base", "set": [seller...], "del": [chave...]}       edita a base de roteirizacao (sem iMile)
  {"acao": "motoristas"}                                        puxa nome, codigo, telefone e CPF do Driver management
  {"acao": "cadastro", "set": [{codigo, funcao, placa, veiculo, telefone, novo_nome?, novo_telefone?, novo_veiculo?, novo_cpf?}]}
      dados do site; os campos novo_* tambem sao gravados no iMile (saveOrUpdate)
Resultado: tabela no resumo do run (GITHUB_STEP_SUMMARY) e codigo de saida 1 se algo falhou.
"""
import json
import re
import os
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coleta_io  # noqa: E402
import forecast_calc as fcalc  # noqa: E402

API = "https://ds.imile.com/lm/express/ops/v1/lm/pickup/"
URL_MOTORISTA = "https://ds.imile.com/hrms/user/associate/list"
URL_DRIVERS = "https://ds.imile.com/lm/express/base/v1/biz/driver/page"
URL_DRIVER = "https://ds.imile.com/lm/express/base/v1/biz/driver/detail?id="
URL_SALVAR_DRIVER = "https://ds.imile.com/lm/express/base/v1/biz/driver/saveOrUpdate"
URL_VEICULOS = "https://ds.imile.com/lm/express/base/v1/api/vehicleMode/vehicleModeList?countryCode=BRA"
CADASTRO = Path(__file__).resolve().parent.parent / "data" / "motoristas.json"
STATION = "DS FM WCL"
MOTIVO = "Troca de Motorista"
LOTE_ATRIBUIR, LOTE_CANCELAR, DIAS_TRANSITO = 5000, 200, 21

# mesma chamada da extensao: token e hub vem dos cookies da sessao logada
JS_API = """(async (url, corpo, recurso) => {
  const ck = n => { const m = document.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : null; };
  let uc = ''; try { uc = JSON.parse(ck('UserInfo')).userCode || ''; } catch (e) {}
  const h = { accept: 'application/json, text/plain, */*', 'content-type': 'application/json', authorization: 'Bearer ' + ck('IMILE_ACCESS_TOKEN'),
    'front-sec': JSON.stringify({ orgId: 10, entId: 10, userCode: uc, moduleId: 10007, client: 'pc' }), hubcode: ck('currentOcCode'),
    lang: ck('LANG') || 'en_US', 'resource-code': recurso, 'sys-name': 'DS', 'sys-portal': 'DS', timezone: ck('TIMEZONE') || '-3', 'x-page-path': location.href };
  try { const r = await fetch(url, { method: corpo === null ? 'GET' : 'POST', credentials: 'include', headers: h, body: corpo === null ? undefined : JSON.stringify(corpo) });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    return { status: r.status, json: j, txt: j ? null : t.slice(0, 300), hub: h.hubcode };
  } catch (e) { return { status: 0, txt: String(e) }; }
})(%s, %s, %s)"""

resultados = []


def registra(item, motorista, status, detalhe):
    resultados.append((item, motorista, status, detalhe))
    print(f"[{status}] {item} | {motorista} | {detalhe}", flush=True)


class IMile:
    def __init__(self):
        import exportar_coleta_nuvem as ex
        if not ex.IMILE_LOGIN or not ex.IMILE_SENHA:
            raise RuntimeError("Defina os segredos IMILE_LOGIN e IMILE_SENHA.")
        ex.garantir_chrome()
        self.ex = ex
        self.sessao = ex.Sessao(ex.conectar_aba())
        ex.verificar_regiao(self.sessao.abrir_tela())   # login + confere que o hub e o DS FM WCL
        self.hub = None

    def chamar(self, url, corpo, recurso="LMOrderManage"):
        expr = JS_API % (json.dumps(url), json.dumps(corpo), json.dumps(recurso))
        for tentativa in range(8):
            r = self.sessao.cdp.avaliar(expr, aguardar_promise=True, timeout=120) or {}
            self.hub = self.hub or r.get("hub")
            j = r.get("json") or {}
            if r.get("status") == 200 and j.get("status") == "success":
                return j.get("resultObject")
            msg = str(j.get("message") or r.get("txt") or f"HTTP {r.get('status')}")
            ocupado = r.get("status") in (0, 408, 425, 429) or (r.get("status") or 0) >= 500 or any(p in msg.lower() for p in ("busy", "too many", "frequent", "timeout", "try again"))
            if not ocupado:
                raise RuntimeError(msg)
            time.sleep(min(2 ** tentativa, 15))
        raise RuntimeError(f"iMile ocupado: {msg}")

    def motorista(self, nome):
        """Nome exato do iMile (como a extensao): primeiro pelo nome inteiro, depois pelo primeiro nome."""
        alvo, vistos = fcalc.norm(nome), {}
        for chave in (nome.strip(), (fcalc.norm(nome).split(" - ", 1)[-1].split() or [""])[0]):
            for m in self.chamar(URL_MOTORISTA, {"ocCodeList": [self.hub], "keyword": chave, "isDriver": 1}) or []:
                if m and m.get("userCode"):
                    vistos[m["userCode"]] = m
            exato = [m for m in vistos.values() if fcalc.norm(m.get("userName")) == alvo]
            if exato:
                return exato[0]
        raise RuntimeError(f'Motorista "{nome}" nao existe no iMile (DS FM WCL) com esse nome exato. Ajuste na base de roteirizacao.')

    def atribuir(self, pacotes, m):
        fim = datetime.now().strftime("%Y-%m-%d 23:59:59")
        self.chamar(API + "assignNew", {
            "operateType": "byQuery",
            "lmPickUpQueryDTO": {"queryType": "order", "numberSearchType": "waybillNo", "numbers": pacotes, "startDate": "2000-01-01 00:00:00",
                                 "endDate": fim, "routeCode": "", "dateSearchType": "createDate", "consignorZipCodes": [], "type": 1},
            "pickupCode": m["userCode"], "pickupName": m["userName"], "stationCode": self.hub, "stationName": STATION})

    def em_transito(self, waybills=None):
        """{waybill: (id, motorista, codigo)} em Pickup In-Transit (lista inteira dos ultimos 21 dias quando waybills=None)."""
        ini = (datetime.now() - timedelta(days=DIAS_TRANSITO if waybills is None else 31)).strftime("%Y-%m-%d 00:00:00")
        fim = datetime.now().strftime("%Y-%m-%d 23:59:59")
        grupos = [None] if waybills is None else [waybills[i:i + 100] for i in range(0, len(waybills), 100)]
        mapa = {}
        for numeros in grupos:
            pag = 1
            while True:
                ro = self.chamar(API + "listPickingUp", {"currentPage": pag, "showCount": 1000 if numeros is None else 100, "numberSearchType": "waybillNo",
                                                          "numbers": numeros or [], "startDate": ini, "endDate": fim, "dateSearchType": "createDate",
                                                          "queryType": "waybillNo", "consignorZipCodes": []}) or {}
                for r in ro.get("results") or []:
                    if r and r.get("waybillNo"):
                        mapa[str(r["waybillNo"])] = (r.get("id"), r.get("driverName") or "", r.get("driverCode") or "")
                p = ro.get("pagination") or {}
                if pag * (p.get("showCount") or 100) >= (p.get("totalResult") or 0):
                    break
                pag += 1
        return mapa

    def cancelar(self, ids):
        falhas = {}
        for i in range(0, len(ids), LOTE_CANCELAR):
            lote = ids[i:i + LOTE_CANCELAR]
            try:
                self.chamar(API + "cancelAssignmentNew", {"operateType": "bySelected", "recordIds": lote, "cancelReason": MOTIVO})
            except RuntimeError:
                for x in lote:   # lote recusado: tenta um a um para isolar o problema
                    try:
                        self.chamar(API + "cancelAssignmentNew", {"operateType": "bySelected", "recordIds": [x], "cancelReason": MOTIVO})
                    except RuntimeError as exc:
                        falhas[x] = str(exc)
        return falhas


def agrupa(fc):
    por = {}
    for s in fc["sellers"]:
        if s["pacotes"]:
            por.setdefault(s["motorista"], []).extend(s["pacotes"])
    return por


def acao_atribuir(p, raw):
    base = fcalc.ler_base(raw)
    fc = fcalc.calcular(base, p.get("overrides") or {})
    if fc["hoje"] != fc["ultimaData"]:
        raise RuntimeError(f"A COLETA GERAL nao tem dados de hoje (ultima data {fc['ultimaData']}). Nada foi atribuido.")
    validos = set(fc["motoristas"])
    sem = [s["vendedor"] for s in fc["sellers"] if s["pacotes"] and s["motorista"] not in validos]
    if sem:
        raise RuntimeError(f"{len(sem)} seller(s) com pacotes sem motorista valido: {'; '.join(sem[:10])}. Nada foi atribuido.")
    for w, vend in fc["semSeller"]:
        registra(w, "-", "IGNORADO", f'VENDEDOR "{vend or "(vazio)"}" nao existe na aba GERAL.')
    im = IMile()
    por = agrupa(fc)
    resolvidos, falhas = {}, []
    for nome in por:
        try:
            resolvidos[nome] = im.motorista(nome)
        except RuntimeError as exc:
            falhas.append(str(exc))
    if falhas:
        raise RuntimeError("Nenhum pacote foi atribuido. Motoristas que nao validaram no iMile:\n" + "\n".join(falhas))
    # sellers novos (e os que ganharam motorista no site) entram na base para os proximos dias
    novos = [s for s in fc["sellers"] if s["novo"] or (s["chave"] in (p.get("overrides") or {}) and s["motorista"] != s["base"])]
    if novos:
        aplica_base(base, [{k: s[k] for k in ("id", "vendedor", "endereco", "bairro", "cidade", "cep", "motorista")} for s in novos], [])
        fcalc.gravar_base(raw, base)
        registra("Base de roteirizacao", "-", "SUCESSO", f"{len(novos)} seller(s) gravado(s) na base.")
    for nome, pacs in por.items():
        m = resolvidos[nome]
        for i in range(0, len(pacs), LOTE_ATRIBUIR):
            lote = pacs[i:i + LOTE_ATRIBUIR]
            try:
                im.atribuir(lote, m)
                registra(f"{len(lote)} pacote(s)", m["userName"], "SUCESSO", "Atribuidos.")
            except RuntimeError as exc:
                registra(f"{len(lote)} pacote(s)", m["userName"], "ERRO", str(exc))


def acao_trocar(p, raw):
    fc = fcalc.calcular(fcalc.ler_base(raw))
    chaves = set(p.get("chaves") or [])
    pacotes = [w for s in fc["sellers"] if s["chave"] in chaves for w in s["pacotes"]]
    if not pacotes:
        raise RuntimeError("Nenhum pacote de hoje para os sellers escolhidos.")
    im = IMile()
    m = im.motorista(p["motorista"])
    alvo = (fcalc.norm(m["userName"]), m["userCode"])
    eh_dele = lambda r: fcalc.norm(r[1]) == alvo[0] or r[2] == alvo[1]
    antes = im.em_transito(pacotes)
    trocar = [w for w in pacotes if w in antes and not eh_dele(antes[w])]
    falhas = im.cancelar([antes[w][0] for w in trocar]) if trocar else {}
    ok = [w for w in trocar if antes[w][0] not in falhas]
    erro = ""
    if ok:
        try:
            im.atribuir(ok, m)
        except RuntimeError as exc:
            erro = str(exc)
    depois = im.em_transito(pacotes)
    confirmados = sum(1 for w in pacotes if w in depois and eh_dele(depois[w]))
    sem_atrib = sum(1 for w in pacotes if w not in antes)
    detalhe = f"{confirmados} de {len(pacotes) - sem_atrib} atribuido(s) confirmados com {m['userName']}; {sem_atrib} sem atribuicao (nao alterados)"
    if falhas:
        detalhe += f"; {len(falhas)} nao desatribuidos: {next(iter(falhas.values()))}"
    if erro:
        detalhe += f"; erro na atribuicao: {erro}"
    registra(f"{len(chaves)} seller(s)", m["userName"], "SUCESSO" if confirmados == len(pacotes) - sem_atrib else "PARCIAL" if confirmados else "ERRO", detalhe)


def acao_desatribuir(p, raw):
    im = IMile()
    antes = im.em_transito()
    if not antes:
        return registra("Pickup In-Transit", "-", "IGNORADO", f"Nada atribuido nos ultimos {DIAS_TRANSITO} dias.")
    ids = [v[0] for v in antes.values()]
    im.cancelar(ids)
    resto = set(v[0] for v in im.em_transito().values()) & set(ids)
    if resto:   # segunda passada para os que ficaram, como a extensao
        im.cancelar(list(resto))
        resto = set(v[0] for v in im.em_transito().values()) & set(ids)
    registra(f"{len(ids)} pacote(s)", "-", "SUCESSO" if not resto else "PARCIAL", f"{len(ids) - len(resto)} desatribuido(s); {len(resto)} continuam atribuidos.")


def aplica_base(base, novos, remover):
    chave = lambda r: fcalc.chave_seller(r.get("id", ""), r["vendedor"])
    por = {chave(r): r for r in base["sellers"]}
    for c in remover:
        por.pop(c, None)
    for r in novos:
        r = {k: fcalc.limpo(r.get(k)) for k in ("id", "vendedor", "endereco", "bairro", "cidade", "cep", "motorista")}
        if not r["vendedor"]:
            continue
        if r["motorista"] and r["motorista"] not in base["motoristas"]:
            raise RuntimeError(f'Motorista "{r["motorista"]}" nao esta na lista de motoristas WCL.')
        por[chave(r)] = r
    base["sellers"] = sorted(por.values(), key=lambda r: (r["motorista"], r["vendedor"]))


def acao_base(p, raw):
    base = fcalc.ler_base(raw)
    if p.get("motoristas"):
        base["motoristas"] = sorted({fcalc.limpo(m) for m in p["motoristas"] if fcalc.limpo(m)})
    chave = lambda r: fcalc.chave_seller(r.get("id", ""), r["vendedor"])
    antes = {chave(r): r for r in base["sellers"]}
    aplica_base(base, p.get("set") or [], p.get("del") or [])
    quando, por = coleta_io.agora(), p.get("por") or "-"
    hist = base.setdefault("hist", [])
    for r in p.get("set") or []:   # historico de quem mudou o que (o site mostra)
        de = (antes.get(chave(r)) or {}).get("motorista", "")
        if de != fcalc.limpo(r.get("motorista")):
            hist.append({"em": quando, "por": por, "vendedor": r["vendedor"], "de": de, "para": fcalc.limpo(r.get("motorista"))})
    for c in p.get("del") or []:
        if c in antes:
            hist.append({"em": quando, "por": por, "vendedor": antes[c]["vendedor"], "de": antes[c].get("motorista", ""), "para": ""})
    del hist[:-3000]
    fcalc.gravar_base(raw, base)
    registra("Base de roteirizacao", "-", "SUCESSO", f"{len(p.get('set') or [])} alterado(s), {len(p.get('del') or [])} removido(s); {len(base['sellers'])} sellers na base.")


def telefone(m):
    """Telefone para o WhatsApp: o do site vence; o do iMile so serve se nao vier mascarado."""
    t = m.get("telefone") or ("" if "*" in (m.get("telefone_imile") or "") else m.get("telefone_imile") or "")
    return t


def mascara_cpf(v):
    d = "".join(c for c in str(v or "") if c.isdigit())
    return f"***.{d[3:6]}.{d[6:9]}-**" if len(d) == 11 else ("***" if d else "")


def ler_cadastro(raw):
    return coleta_io._abre(raw, json.loads(CADASTRO.read_text(encoding="utf-8"))) if CADASTRO.exists() else {"motoristas": []}


def gravar_cadastro(raw, cad):
    cad["atualizado"] = coleta_io.agora()
    cad["motoristas"].sort(key=lambda m: m["nome"])
    CADASTRO.write_text(json.dumps(coleta_io._cifra(raw, cad)), encoding="utf-8")


def acao_motoristas(p, raw):
    """Driver management (ativos do DS FM WCL): nome, codigo, telefone e CPF (mascarado). Campos do site ficam."""
    im = IMile()
    lista, pag = [], 1
    while True:
        ro = im.chamar(URL_DRIVERS, {"currentPage": pag, "showCount": 100, "showSubOrganizationEmployee": 1, "isDtl": "", "multiDriverCode": "", "vehicleModels": [],
                                     "driverCode": "", "driverName": "", "functional": "", "vendorCode": "", "stationCode": im.hub, "status": "ACTIVE", "deptCode": "",
                                     "postCode": "", "employeeTypeList": [], "auditStatus": "PASS", "auditType": ""}, "DriverManageCenter") or {}
        lista += ro.get("results") or []
        if pag * 100 >= ((ro.get("pagination") or {}).get("totalResult") or 0):
            break
        pag += 1
    cad = ler_cadastro(raw)
    cad["veiculos"] = sorted({fcalc.limpo(v.get("vehicleModel")) for v in im.chamar(URL_VEICULOS, None, "DriverManageCenter") or [] if v.get("vehicleModel")})
    por = {m["codigo"]: m for m in cad["motoristas"]}
    vistos = set()
    for d in lista:
        cod = str(d.get("driverCode") or "").upper()
        if not cod:
            continue
        det = im.chamar(URL_DRIVER + str(d.get("id")), None, "DriverManageCenter") or {}
        tel = "".join(c for c in str(det.get("driverPhone") or d.get("driverPhone") or "") if c.isdigit() or c == "*")
        m = por.setdefault(cod, {"codigo": cod, "funcao": "ajudante" if "(AJ)" in str(d.get("driverName")).upper() else "motorista", "placa": "", "veiculo": "", "telefone": ""})
        m.update(nome=fcalc.limpo(det.get("driverName") or d.get("driverName")), telefone_imile=tel,
                 cpf=mascara_cpf(((det.get("certificates") or {}).get("ID_CARD") or {}).get("number")), veiculo_imile=fcalc.limpo(det.get("vehicleModel")), ativo=True)
        if m["funcao"] == "motorista" and not m.get("veiculo"):
            m["veiculo"] = m["veiculo_imile"]
        vistos.add(cod)
    for cod, m in por.items():
        if cod not in vistos:
            m["ativo"] = False
    cad["motoristas"] = list(por.values())
    gravar_cadastro(raw, cad)
    sem_tel = sum(1 for m in por.values() if m.get("ativo") and not telefone(m))
    registra(f"{len(vistos)} motorista(s)", "-", "SUCESSO", f"Sincronizado com o iMile; {len(por) - len(vistos)} inativo(s); {sem_tel} sem telefone completo.")


def corpo_edicao(d, gestao):
    """Porte de montarCorpoEdicao da extensao: o saveOrUpdate exige o cadastro inteiro, nao so o campo alterado."""
    v = lambda x: "" if x is None else x
    b = {"vehicleModel": v(d.get("vehicleModel")), "driverType": d.get("driverType"), "driverName": d.get("driverName"), "functionals": d.get("functionals"),
         "postId": v(d.get("postId")), "employmentType": d.get("employmentType"), "phoneAreaCode": v(d.get("phoneAreaCode")) or "+55",
         "_driverPhone": d.get("driverPhone"), "hubCode": d.get("hubCode"), "managementType": gestao}
    for k in ("driverProvinceCode", "driverCityCode", "driverProvince", "driverCity", "driverLicenseCityCode", "driverLicenseCity",
              "driverLicenseProvinceCode", "driverLicenseProvince", "driverAddress", "birthDate"):
        b[k] = v(d.get(k))
    bi, ti = d.get("bankInfo") or {}, d.get("taxInfo") or {}
    b.update(bankCode=v(bi.get("bankCode")), branchNumber=v(bi.get("branchNumber")),
             bankAccounts=f'{v(bi.get("bankAccount"))}-{v(bi.get("bankAccountCheckDigit"))}' if bi.get("bankAccount") or bi.get("bankAccountCheckDigit") else "-",
             accountName=v(bi.get("accountName")), bankName=v(bi.get("bankName")), bankBranch=v(bi.get("bankBranch")), accountNames=v(bi.get("accountNames")),
             accountNumber=v(bi.get("accountNumber")), swiftCode=v(bi.get("swiftCode")), taxType=ti.get("taxType"), gstRegistered=ti.get("gstRegistered"),
             abnName=v(ti.get("abnName")), abnNumber=v(ti.get("abnNumber")), vendorName=d.get("vendorName"), vendorCode=d.get("vendorCode"),
             vendorOrgId=v(d.get("vendorOrgId")), dtlUserCode=v(d.get("dtlUserCode")), deviceIds=d.get("deviceIds"),
             otpVerificationMode=v(d.get("otpVerificationMode")), faceInfoDTO=d.get("faceInfo"))
    dados, certs = {}, {}
    for t, c in (d.get("certificates") or {}).items():
        c = c or {}
        for k in ("type", "number", "imageUrl1", "imageFileKey1", "imageUrl2", "imageFileKey2"):
            b[f"{t}-{k}"] = c.get(k)
        b[f"{t}-effectiveTime"], b[f"{t}-expirationTime"] = c.get("effectiveTime"), c.get("expirationTime")
        img = lambda url, chave: [{"url": url, "httpUrl": url, "urlPath": chave}] if url else []
        dados[t] = {"label": c.get("typeDesc"), "type": c.get("type"), "number": c.get("number"), "effectiveTime": v(c.get("effectiveTime")),
                    "expirationTime": v(c.get("expirationTime")), "images": {"front": img(c.get("imageUrl1"), c.get("imageFileKey1")), "back": img(c.get("imageUrl2"), c.get("imageFileKey2"))}}
        frente, verso = dados[t]["images"]["front"], dados[t]["images"]["back"]
        certs[t] = {**dados[t], "imageUrl1": frente[0]["urlPath"] if frente else None, "imageFileKey1": frente[0]["urlPath"] if frente else None}
        if verso:
            certs[t].update(imageUrl2=verso[0]["urlPath"], imageFileKey2=verso[0]["urlPath"])
    b.update(facePathList={}, certificateData=dados, certUpdateDate=str(int(time.time() * 1000)), hubName=d.get("hubName"),
             postNameEn=v(d.get("postNameEn")) if d.get("postId") else "", postNameCn=v(d.get("postNameCn")) if d.get("postId") else "",
             id=d.get("id"), driverCode=d.get("driverCode"), certificates=certs,
             taxInfo={"taxPayingCountry": d.get("countryCode"), "taxType": v(ti.get("taxType")), "gstRegistered": v(ti.get("gstRegistered")), "abnName": v(ti.get("abnName")), "abnNumber": v(ti.get("abnNumber"))},
             bankInfo={"bankCode": v(bi.get("bankCode")), "branchNumber": v(bi.get("branchNumber")), "bankAccount": v(bi.get("bankAccount")), "bankAccountCheckDigit": v(bi.get("bankAccountCheckDigit")), "accountName": v(bi.get("accountName"))})
    return b


def editar_imile(im, cod, novo):
    """Grava no iMile nome, telefone, tipo de veiculo e CPF (o que vier preenchido) e confere relendo o cadastro."""
    reg = next((d for st in ("ACTIVE", "DISABLED") for d in (im.chamar(URL_DRIVERS, {"currentPage": 1, "showCount": 20, "showSubOrganizationEmployee": 1, "isDtl": "",
               "multiDriverCode": "", "vehicleModels": [], "driverCode": cod, "driverName": "", "functional": "", "vendorCode": "", "stationCode": im.hub, "status": st,
               "deptCode": "", "postCode": "", "employeeTypeList": [], "auditStatus": "PASS", "auditType": ""}, "DriverManageCenter") or {}).get("results") or []
               if str(d.get("driverCode")).upper() == cod), None)
    if not reg:
        raise RuntimeError("Driver code nao encontrado nesta station.")
    d = im.chamar(URL_DRIVER + str(reg["id"]), None, "DriverManageCenter") or {}
    b = corpo_edicao(d, reg.get("managementType"))
    if novo.get("nome"):
        b["driverName"] = novo["nome"]
    if novo.get("telefone"):
        b["driverPhone"] = novo["telefone"]
    if novo.get("veiculo"):
        b["vehicleModel"] = novo["veiculo"]
    if novo.get("cpf"):
        if "ID_CARD" not in b["certificateData"]:
            raise RuntimeError("O cadastro nao tem documento RG/CPF para alterar.")
        b["ID_CARD-number"] = b["certificateData"]["ID_CARD"]["number"] = b["certificates"]["ID_CARD"]["number"] = novo["cpf"]
    im.chamar(URL_SALVAR_DRIVER, b, "DriverManageCenter")
    d2 = im.chamar(URL_DRIVER + str(reg["id"]), None, "DriverManageCenter") or {}
    erros = [c for c, ok in (("nome", not novo.get("nome") or fcalc.norm(d2.get("driverName")) == fcalc.norm(novo["nome"])),
                             ("veiculo", not novo.get("veiculo") or fcalc.norm(d2.get("vehicleModel")) == fcalc.norm(novo["veiculo"]))) if not ok]
    return d2, erros


def acao_cadastro(p, raw):
    cad = ler_cadastro(raw)
    por = {m["codigo"]: m for m in cad["motoristas"]}
    n, im = 0, None
    for x in p.get("set") or []:
        imile = {k: fcalc.limpo(x.get("novo_" + k)) for k in ("nome", "telefone", "veiculo", "cpf")}
        imile = {k: (re.sub(r"\D", "", v) if k in ("telefone", "cpf") else v.upper() if k == "nome" else v) for k, v in imile.items() if v}
        if imile:
            if imile.get("telefone") and not re.fullmatch(r"\d{10,11}", imile["telefone"]):
                raise RuntimeError(f"Telefone invalido para {x.get('codigo')} (DDD + numero).")
            if imile.get("veiculo") and cad.get("veiculos") and imile["veiculo"] not in cad["veiculos"]:
                raise RuntimeError(f"Tipo de veiculo {imile['veiculo']} nao existe no iMile. Validos: {', '.join(cad['veiculos'])}.")
            im = im or IMile()
            cod = str(x.get("codigo", "")).upper()
            try:
                d2, erros = editar_imile(im, cod, imile)
                m = por.get(cod)
                if m:
                    m.update(nome=fcalc.limpo(d2.get("driverName")) or m["nome"], veiculo_imile=fcalc.limpo(d2.get("vehicleModel")),
                             telefone_imile=re.sub(r"[^\d*]", "", str(d2.get("driverPhone") or "")) or m.get("telefone_imile", ""),
                             **({"cpf": mascara_cpf(imile["cpf"])} if imile.get("cpf") else {}))
                registra(cod, imile.get("nome", "-"), "PARCIAL" if erros else "SUCESSO",
                         f"iMile: {', '.join(imile)} gravado(s)" + (f"; conferencia divergiu em {', '.join(erros)}" if erros else ""))
            except RuntimeError as exc:
                registra(cod, "-", "ERRO", f"iMile: {exc}")
        m = por.get(str(x.get("codigo", "")).upper())
        if not m:
            continue
        funcao = "ajudante" if x.get("funcao") == "ajudante" else "motorista"
        placa = fcalc.limpo(x.get("placa")).upper().replace("-", "")
        if funcao == "motorista" and placa and not re.fullmatch(r"[A-Z]{3}\d[A-Z0-9]\d{2}", placa):
            raise RuntimeError(f"Placa invalida para {m['nome']}: {placa}")
        m.update(funcao=funcao, ajudante_de=str(x.get("ajudante_de", m.get("ajudante_de")) or "").upper() if funcao == "ajudante" else "",
                 placa=placa if funcao == "motorista" else "", veiculo=fcalc.limpo(x.get("veiculo")) if funcao == "motorista" else "",
                 telefone="".join(c for c in str(x.get("telefone") or "") if c.isdigit()))
        n += 1
    gravar_cadastro(raw, cad)
    registra(f"{n} cadastro(s)", "-", "SUCESSO", "Dados do site gravados.")


USERS = Path(__file__).resolve().parent.parent / "data" / "users.json"


def acao_usuarios(p, raw):
    """Grava acessos ja cifrados no navegador do admin (perfil e, se houver senha, a chave embrulhada)."""
    D = json.loads(USERS.read_text(encoding="utf-8"))
    por = {u["login"]: u for u in D["users"]}
    for u in p.get("set") or []:
        login = re.sub(r"\s+", "", str(u.get("login", ""))).lower()
        if not login or u.get("role") not in ("admin", "colaborador", "ajudante", "motorista") or not isinstance(u.get("p"), dict) or not {"iv", "ct"} <= u["p"].keys():
            raise ValueError(f"Acesso invalido: {login!r}")
        if u.get("novo") and login in por:   # cadastro novo nunca sobrescreve (nem troca a senha de) um acesso que ja existe
            raise ValueError(f"Usuario ja existe: {login}")
        if (u.get("novo") or login not in por) and not re.fullmatch(r"[a-z0-9._-]{3,32}", login):
            raise ValueError(f"Usuario invalido (3 a 32 caracteres: letras minusculas, numeros, ponto, hifen ou _): {login!r}")
        campos = {"role": u["role"], "active": bool(u.get("active")), "p": u["p"]}
        if u.get("key"):
            campos.update(salt=u["salt"], iv=u["iv"], key=u["key"], _troca=False)
        elif login not in por:
            raise ValueError(f"Acesso novo sem senha: {login}")
        por.setdefault(login, {"login": login, "created": time.strftime("%Y-%m-%dT%H:%M:%S")}).update(campos)
        registra("Acesso", login, "SUCESSO", "gravado")
    if not any(u["role"] == "admin" and u.get("active", True) for u in por.values()):
        raise ValueError("Precisa sobrar ao menos um admin ativo.")
    D["users"] = list(por.values())
    USERS.write_text(json.dumps(D, ensure_ascii=False, indent=2), encoding="utf-8")


def acao_permissoes(p, raw):
    telas = {"visao", "coletas", "performance", "forecast", "roteirizacao", "financeiro", "avisos"}
    acc = p.get("acc") or {}
    if not acc or set(acc) - {"colaborador", "ajudante", "motorista"} or any(set(v) - telas for v in acc.values()):
        raise ValueError("Permissoes invalidas.")
    D = json.loads(USERS.read_text(encoding="utf-8"))
    D["acc"] = acc
    USERS.write_text(json.dumps(D, ensure_ascii=False, indent=2), encoding="utf-8")
    registra("Permissoes", "-", "SUCESSO", "gravadas")


ACOES = {"permissoes": acao_permissoes, "atribuir": acao_atribuir, "trocar": acao_trocar, "desatribuir": acao_desatribuir, "base": acao_base, "motoristas": acao_motoristas, "cadastro": acao_cadastro, "usuarios": acao_usuarios}


def ler_pedido():
    texto = os.environ.get("PEDIDO")
    if not texto and os.environ.get("GITHUB_EVENT_PATH"):
        texto = (json.loads(Path(os.environ["GITHUB_EVENT_PATH"]).read_text(encoding="utf-8")).get("inputs") or {}).get("pedido")
    return json.loads(texto or "{}")


def main():
    p = ler_pedido()
    acao = ACOES.get(p.get("acao"))
    if not acao:
        sys.exit(f"Acao desconhecida: {p.get('acao')!r}")
    try:
        acao(p, coleta_io.chave_dados())
    except Exception as exc:
        registra(p["acao"], "-", "ERRO", str(exc))
    resumo = os.environ.get("GITHUB_STEP_SUMMARY")
    if resumo:
        with open(resumo, "a", encoding="utf-8") as fh:
            fh.write(f"### {p['acao']} ({p.get('por', 'agendado')})\n\n| Item | Motorista | Status | Detalhe |\n|---|---|---|---|\n")
            fh.writelines(f"| {a} | {b} | {c} | {str(d).replace('|', '/').replace(chr(10), ' ')} |\n" for a, b, c, d in resultados)
    return 1 if any(r[2] == "ERRO" for r in resultados) else 0


if __name__ == "__main__":
    sys.exit(main())
