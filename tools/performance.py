import base64
import gzip
import json
import os
import re
import sys
import time
from datetime import date, timedelta
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coleta_io
import forecast_calc as fc

DIAS_REABERTOS = 7
DIAS_GUARDADOS = 45
LOTE_CENTRAL = 1000
ORCAMENTO_CENTRAL_SEG = int(os.environ.get("WC_CENTRAL_SEG", "420"))
SIGLAS_PROPRIAS = {"WCL", "CWL"}
COL, ATR, JUS, PEN = 0, 1, 2, 3

COLETADO = "Coletado"
SEM_CONSULTA = "Sem consulta"
EM_ROTA = "Em rota"
DROP = "DROP Recebeu"
TERCEIRO = "Coletado por "
CANCELADO = "Pacote cancelado ou fora da DS FM WCL"
MISS = "Miss Scan / Outra DS"
FORA_HORA = "Fora de hora"
BAIXAS = {"Loja Fechada", "Produto Indisponível", "Código de Coleta Não Informado", "Endereço Divergente",
          "Não Localizei o Endereço", "Erro do Sistema"}
ERROS_OCORRENCIA = {"KWAI": "KWAI - Erro na ocorrência", "SMARTENVIOS": "SMARTENVIOS - Erro na ocorrência"}
JUSTIFICADOS = BAIXAS | {CANCELADO, MISS} | set(ERROS_OCORRENCIA.values())
CLIENTES = {"TIKTOK_BRA_L2L PICK UP": "TIKTOK", "TIKTOK_BRA_L2L DROP OFF": "TIKTOK DROP OFF"}
JANELA_SHEIN, JANELA_PADRAO = (8, 17), (7, 18)

MOTIVOS = {m: destino for destino, motivos in {
    "Produto Indisponível": ["unprepared package", "outros", "fm/overzone", "empty package1", "damaged internal product",
                             "miss subpackage", "fragile", "fm/robbed", "fmdamaged", "fm/lost", "llegal product",
                             "packaging cannot meet standard", "oversize/overweight", "lost order", "dc problem",
                             "low volume", "ds problem", "not arrived", "ds abnormality", "damaged", "refuse to accept",
                             "client absent", "robbed", "fm/damaged"],
    "Loja Fechada": ["local fechado", "change of pick-up time", "change of delivery time", "client cannot be contacted"],
    "Seller no Drop-off": ["sorting errors"],
    "Estouro": ["backlog in piso", "pr064601", "pr065001", "capacity is insufficient, transfer parcels"],
    "Código de Coleta Não Informado": ["pr019901", "collection code not provided"],
    "Acidente de carro": ["pr064801"],
    "Problema no Sistema": ["pr065101"],
    "Greve": ["pr064901"],
    "Não Localizei o Endereço": ["fm/wrong phone number", "fm/wrong address", "change of delivery address"],
    "Endereço Divergente": ["wrong/unknown address", "wrong phone number"],
    "Razão Climática": ["pr064701"],
    "Não Passei pelo Endereço": ["force majeure"],
}.items() for m in motivos}


def cliente_padrao(nome):
    nome = fc.limpo(nome).upper()
    return CLIENTES.get(nome, nome) or "SEM CLIENTE"


def hora_de(texto):
    m = re.search(r"(?:^|[ T])(\d{2}):\d{2}", str(texto or ""))
    return int(m[1]) if m else -1


def status_central(dia, c):
    tipo, motivo, quando, declarado, estacao, motorista = c[:6]
    if tipo == "First Mile" and motivo and quando[:10] == dia:
        return MOTIVOS.get(motivo.lower(), motivo)
    if not declarado:
        return CANCELADO
    if estacao.lower().startswith("drop"):
        return DROP
    sigla = motorista.split(" - ")[0].strip() if " - " in motorista else ""
    if sigla and sigla.upper() not in SIGLAS_PROPRIAS:
        return TERCEIRO + sigla
    return MISS if estacao else EM_ROTA


def momento(bip):
    return f"{bip[0]}T{bip[1]}"


def motorista(c, bip, atribuido):
    central = c[5] if c else ""
    if bip and c and len(c) > 6 and c[6][:16] < momento(bip):
        central = ""
    for nome in (central, bip[2] if bip else "", atribuido):
        if nome and nome.strip().lower() != "system":
            return nome.strip()
    return ""


def descarga(cat, c):
    if cat not in (COL, ATR) or not c:
        return "—"
    return "Sim" if c[4] else "Não"


def classificar(dia, sellers, wbs, idx, central, bipes):
    chave = [(fc.norm(s[1]), s[6]) for s in sellers]
    linhas, visitados = [], set()
    for wb, i in zip(wbs, idx):
        bip, c = bipes.get(wb), central.get(wb)
        atraso = bip[0] if bip and bip[0] > dia else None
        if atraso:
            bip = None
            if c and len(c) > 6 and c[6][:10] > dia:
                c = c[:4] + ["", ""] + c[6:]
        if bip:
            linha = [COL, COLETADO, hora_de(bip[1]), "", None]
        elif not c:
            linha = [PEN, SEM_CONSULTA, -1, "", None]
        else:
            st = status_central(dia, c)
            if st == DROP or st.startswith(TERCEIRO):
                linha = [COL, st, -1, "", None]
            else:
                linha = [PEN, st, hora_de(c[2]) if c[2][:10] == dia else -1, "", None]
        linha[3] = motorista(c, bip, sellers[i][2])
        linha[4] = atraso
        if linha[0] == COL:
            visitados.add(chave[i])
        linhas.append(linha)
    for linha, i in zip(linhas, idx):
        if linha[0] != PEN:
            continue
        cliente = sellers[i][6]
        if linha[1] == EM_ROTA:
            linha[1] = ERROS_OCORRENCIA.get(cliente, EM_ROTA)
        lo, hi = JANELA_SHEIN if cliente.startswith("SHEIN") else JANELA_PADRAO
        if linha[1] in BAIXAS and linha[2] >= 0 and not lo <= linha[2] <= hi and chave[i] not in visitados:
            linha[1] = FORA_HORA
        elif linha[1] in JUSTIFICADOS:
            linha[0] = JUS
    return linhas


def ler(raw, arq, vazio=None):
    arq = Path(arq)
    if not arq.exists():
        return vazio
    o = json.loads(arq.read_text())
    return json.loads(gzip.decompress(AESGCM(raw).decrypt(base64.b64decode(o["iv"]), base64.b64decode(o["ct"]), None)))


def gravar(raw, arq, obj):
    iv = os.urandom(12)
    dados = gzip.compress(json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode(), 6)
    tmp = Path(f"{arq}.tmp")
    tmp.parent.mkdir(parents=True, exist_ok=True)
    tmp.write_text(json.dumps({"iv": coleta_io.b64(iv), "ct": coleta_io.b64(AESGCM(raw).encrypt(iv, dados, None))}))
    os.replace(tmp, arq)


def ler_indice(pasta):
    arq = Path(pasta) / "perf-index.json"
    return json.loads(arq.read_text()) if arq.exists() else {"dias": [], "falhas": {}}


def marcar(pasta, dia, falha, ativa):
    ix = ler_indice(pasta)
    atuais = set(ix["falhas"].get(dia, []))
    atuais = atuais | {falha} if ativa else atuais - {falha}
    ix["falhas"][dia] = sorted(atuais)
    ix["falhas"] = {d: f for d, f in ix["falhas"].items() if f}
    ix["dias"] = sorted(p.stem[5:] for p in Path(pasta).glob("perf-????-??-??.json"))
    ix["atualizado"] = coleta_io.agora()
    Path(pasta).mkdir(parents=True, exist_ok=True)
    (Path(pasta) / "perf-index.json").write_text(json.dumps(ix))


def guardar_bipes(raw, pasta, dia, registros):
    if not registros:
        return
    pac = {}
    for r in sorted(registros, key=lambda r: r[1]):
        pac.setdefault(r[0], [r[1][11:16], r[7], str(r[4]), r[5], r[3]])
    gravar(raw, Path(pasta) / f"bipes-{dia.isoformat()}.json", pac)


def montar_forecast(calculo, planilha_waybill):
    cab = [fc.norm(str(c or "").split("|")[0]) for c in planilha_waybill[0]]
    i_pac = next(i for i, c in enumerate(cab) if c in ("PACOTES", "PACOTE", "WAYBILL"))
    i_cli = cab.index("NOME DO CLIENTE") if "NOME DO CLIENTE" in cab else -1
    cliente_de = {}
    for l in planilha_waybill[1:]:
        cliente_de.setdefault(fc.codigo(fc.cel(l, i_pac)), cliente_padrao(fc.cel(l, i_cli)))
    sellers, posicao, wbs, idx = [], {}, [], []
    for s in calculo["sellers"]:
        for wb in s["pacotes"]:
            cliente = cliente_de.get(wb, "SEM CLIENTE")
            k = (s["chave"], cliente)
            if k not in posicao:
                posicao[k] = len(sellers)
                sellers.append([s["id"], s["vendedor"], s["motorista"], s["cidade"], s["bairro"], s["regiao"], cliente, s.get("endereco", ""), s.get("prioridade", "")])
            wbs.append(wb)
            idx.append(posicao[k])
    return {"sellers": sellers, "wb": wbs, "s": idx}


def congelar(raw, pasta, log=print):
    dia = fc.hoje()
    if date.fromisoformat(dia).weekday() == 6:
        return
    try:
        planilhas = (fc.abas(fc.baixar(fc.ID_GERAL)), fc.abas(fc.baixar(fc.ID_BASE)))
        calculo = fc.calcular(fc.ler_base(raw), planilhas=planilhas)
        if calculo["ultimaData"] != dia or not calculo["totalHoje"]:
            raise RuntimeError("a COLETA GERAL nao esta com a data de hoje")
        novo = montar_forecast(calculo, planilhas[0]["WAYBILL"])
        if not novo["wb"]:
            raise RuntimeError("forecast sem pacotes")
        arq = Path(pasta) / f"forecast-{dia}.json"
        antigo = ler(raw, arq, {})
        gravar(raw, arq, dict(novo, dia=dia, atualizado=coleta_io.agora(), c=antigo.get("c", {})))
        marcar(pasta, dia, "forecast", False)
        log(f"Performance: forecast do dia guardado ({len(novo['wb'])} waybills).")
    except Exception as exc:
        log(f"AVISO Performance: forecast nao guardado: {exc}")
        marcar(pasta, dia, "forecast", not (Path(pasta) / f"forecast-{dia}.json").exists())


def _bipes(raw, pasta, desde):
    todos, por_dia = {}, {}
    for arq in sorted(Path(pasta).glob("bipes-????-??-??.json")):
        dia = arq.stem[6:]
        if dia < desde:
            continue
        por_dia[dia] = ler(raw, arq)
        for wb, b in por_dia[dia].items():
            todos.setdefault(wb, (dia, b[0], b[1]))
    return todos, por_dia


def _resumo(dia, snap, linhas, fora, coleta):
    grupos = {}
    for wb, i, l in zip(snap["wb"], snap["s"], linhas):
        k = (i, l[0], l[1], l[2], l[3], l[4], descarga(l[0], snap["c"].get(wb)))
        grupos[k] = grupos.get(k, 0) + 1
    extras = {}
    for wb, hora, op, sid, seller, cliente in fora:
        k = (sid, seller, cliente_padrao(cliente), op)
        extras[k] = extras.get(k, 0) + 1
    return {"dia": dia, "atualizado": coleta_io.agora(), "sellers": snap["sellers"], "coleta": coleta,
            "g": [list(k) + [n] for k, n in grupos.items()], "fora": [list(k) + [n] for k, n in extras.items()]}


def guardar_consulta(snap, dia, wb, novo):
    antigo = snap["c"].get(wb)
    if antigo and antigo[2][:10] == dia and novo[2][:10] != dia:
        novo = antigo[:3] + novo[3:]
    snap["c"][wb] = novo


def _consultar(candidatos, consultar, snaps, log):
    limite, falhou, seguidas = time.monotonic() + ORCAMENTO_CENTRAL_SEG, set(), 0
    wbs = list(candidatos)
    for i in range(0, len(wbs), LOTE_CENTRAL):
        if time.monotonic() > limite:
            log(f"Performance: tempo do Central Waybill esgotado; restam {len(wbs) - i} waybills para a proxima execucao.")
            falhou.update(d for wb in wbs[i:] for d in candidatos[wb] if snaps[d]["c"].get(wb, [""] * 7)[6][:10] <= d)
            break
        lote = wbs[i:i + LOTE_CENTRAL]
        inicio = time.monotonic()
        try:
            achados = consultar(lote)
        except Exception as exc:
            log(f"ERRO Performance: Central Waybill: {exc}")
            seguidas += 1
            falhou.update(d for wb in lote for d in candidatos[wb])
            if seguidas == 2:
                log("ERRO Performance: duas falhas seguidas no Central Waybill; consulta interrompida.")
                falhou.update(d for wb in wbs[i:] for d in candidatos[wb])
                break
            continue
        seguidas = 0
        log(f"Central Waybill: lote respondido em {time.monotonic() - inicio:.0f}s")
        if any(c[1] and not re.match(r"\d{4}-\d{2}-\d{2}", c[2]) for c in achados.values()):
            log("AVISO Performance: data da ocorrencia em formato inesperado no Central Waybill.")
        agora = coleta_io.agora()
        for wb in lote:
            for dia in candidatos[wb]:
                guardar_consulta(snaps[dia], dia, wb, achados.get(wb, [""] * 6) + [agora])
    return falhou


def linhas_do_dia(dia, snap, bipes):
    if "final" not in snap:
        return classificar(dia, snap["sellers"], snap["wb"], snap["s"], snap["c"], bipes)
    linhas = []
    for wb, f in zip(snap["wb"], snap["final"]):
        bip = bipes.get(wb)
        linhas.append(f + [bip[0] if bip and bip[0] > dia else None])
    return linhas


def atualizar(raw, pasta, consultar=None, log=print, exportados=()):
    pasta = Path(pasta)
    hoje = date.fromisoformat(fc.hoje())
    desde = (hoje - timedelta(days=DIAS_REABERTOS)).isoformat()
    snaps = {p.stem[9:]: ler(raw, p) for p in sorted(pasta.glob("forecast-????-??-??.json")) if p.stem[9:] >= desde}
    desde_bipes = (hoje - timedelta(days=DIAS_REABERTOS + 3)).isoformat()
    bipes, por_dia = _bipes(raw, pasta, desde_bipes)

    candidatos, ordem = {}, {}
    for dia in sorted(snaps, reverse=True):
        s = snaps[dia]
        for wb, l in zip(s["wb"], linhas_do_dia(dia, s, bipes)):
            c, bip = s["c"].get(wb), bipes.get(wb)
            if bip and bip[0] <= dia:
                if c and c[6][:16] >= momento(bip) and c[4]:
                    continue
                ordem[wb] = (c[6] if c else "", 1)
            elif "final" in s:
                continue
            elif l[0] == PEN or l[1] in ERROS_OCORRENCIA.values() or (l[0] == COL and not c[4]):
                ordem[wb] = (c[6] if c else "", 0)
            else:
                continue
            candidatos.setdefault(wb, []).append(dia)
    candidatos = {wb: candidatos[wb] for wb in sorted(candidatos, key=ordem.get)}
    falhou = _consultar(candidatos, consultar, snaps, log) if consultar else {d for ds in candidatos.values() for d in ds}

    previstos = {wb for s in snaps.values() for wb in s["wb"]}
    anteriores = (hoje - timedelta(days=2 * DIAS_REABERTOS)).isoformat()
    for p in pasta.glob("forecast-????-??-??.json"):
        if anteriores <= p.stem[9:] < desde:
            previstos.update(ler(raw, p)["wb"])
    for dia, s in snaps.items():
        linhas = linhas_do_dia(dia, s, bipes)
        if "final" not in s and dia < hoje.isoformat() and dia in exportados and dia not in falhou:
            s["final"] = [l[:4] for l in linhas]
            log(f"Performance: dia {dia} fechado; o resultado nao muda mais.")
        fora = [[wb] + b for wb, b in por_dia.get(dia, {}).items() if wb not in previstos]
        s["res"] = [[l[0], l[1], l[4], l[3], descarga(l[0], s["c"].get(wb))] for wb, l in zip(s["wb"], linhas)]
        s["fora"] = [[f[0], f[1], f[2], f[4]] for f in fora]
        gravar(raw, pasta / f"forecast-{dia}.json", s)
        gravar(raw, pasta / f"perf-{dia}.json", _resumo(dia, s, linhas, fora, max((b[0] for b in por_dia.get(dia, {}).values()), default=None)))
        marcar(pasta, dia, "central", dia in falhou)

    corte = (hoje - timedelta(days=DIAS_GUARDADOS)).isoformat()
    for arq in pasta.glob("*-????-??-??.json"):
        if arq.stem[-10:] < (desde_bipes if arq.name.startswith("bipes-") else corte):
            arq.unlink()
    log(f"Performance: {len(snaps)} dia(s) recalculado(s).")
