"""Forecast do dia (porte da extensao IMILE & WCOVALI): COLETA GERAL (GERAL + WAYBILL) x base de roteirizacao.

As duas planilhas do Drive sao publicas (export xlsx sem login). A base de roteirizacao fica cifrada em
data/roteirizacao.json (mesma chave WC_DATA_KEY dos demais arquivos).

Uso:  python tools/forecast_calc.py <pasta_saida>    -> <pasta_saida>/forecast.json cifrado
"""
import io
import json
import re
import sys
import unicodedata
import urllib.request
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coleta_io  # noqa: E402

ID_GERAL = "1c41Ubgc_hQDwersG3Z5KdmZ3F7ef_Z65"   # WCOVALI - COLETA GERAL
ID_BASE = "1BLJtf2hce4hf8HVc-A4GmySW-aPsv1q1"    # MAPEAMENTO SELLERS
BASE = Path(__file__).resolve().parent.parent / "data" / "roteirizacao.json"
BRT = timezone(timedelta(hours=-3))

FC = {
    "data": ["COLETA PREVISTA"], "id": ["ID DO VENDEDOR"], "motorista": ["MOTORISTA", "MOTORISTAS"],
    "vendedor": ["VENDEDOR"], "endereco": ["ENDERECO"], "bairro": ["BAIRRO"], "cidade": ["CIDADE"],
    "cep": ["CEP"], "estado": ["ESTADO"], "regiao": ["REGIAO"], "prioridade": ["TIPO PRIORIDADE"],
    "pacote": ["PACOTES", "PACOTE", "WAYBILL"],
}


def norm(v):
    t = unicodedata.normalize("NFD", "" if v is None else str(v))
    return re.sub(r"\s+", " ", "".join(c for c in t if not unicodedata.combining(c))).strip().upper()


def limpo(v):
    return re.sub(r"\s+", " ", "" if v is None else str(v)).strip()


def codigo(v):
    if v is None:
        return ""
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return re.sub(r"\.0$", "", str(v).strip())


def cel(l, i):
    return l[i] if 0 <= i < len(l) else None


def chave_nome(v):
    return norm(limpo(v))


def chave_seller(id_, vendedor):
    return f"ID:{id_}" if id_ else f"N:{chave_nome(vendedor)}"


def hoje():
    return datetime.now(BRT).date().isoformat()


def data_iso(v):
    if isinstance(v, datetime):
        return v.date().isoformat()
    if isinstance(v, date):
        return v.isoformat()
    if isinstance(v, (int, float)) and 20000 < v < 80000:
        return (date(1899, 12, 30) + timedelta(days=int(v))).isoformat()
    s = limpo(v)
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        return "-".join(m.groups())
    m = re.match(r"^(\d{1,2})/(\d{1,2})/(\d{4})", s)
    return f"{m[3]}-{int(m[2]):02d}-{int(m[1]):02d}" if m else ""


def baixar(id_):
    url = f"https://docs.google.com/spreadsheets/d/{id_}/export?format=xlsx"
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "wcovali"}), timeout=120) as r:
        dados = r.read()
    if dados[:2] != b"PK":
        raise RuntimeError(f"planilha {id_} nao veio como xlsx (perdeu o compartilhamento publico?)")
    return dados


def abas(xlsx):
    import openpyxl
    wb = openpyxl.load_workbook(io.BytesIO(xlsx), read_only=True, data_only=True)
    return {norm(ws.title): [list(r) for r in ws.iter_rows(values_only=True)] for ws in wb.worksheets}


def colunas(cab, campos, obrigatorios, nome):
    cab = [norm(str(c or "").split("|")[0]) for c in cab]
    idx = {c: next((i for i, h in enumerate(cab) if h in [norm(x) for x in FC[c]]), -1) for c in campos}
    falta = [FC[c][0] for c in obrigatorios if idx[c] < 0]
    if falta:
        raise RuntimeError(f'Na aba "{nome}" faltam as colunas: {", ".join(falta)}.')
    return idx


def ler_base(raw):
    return coleta_io._abre(raw, json.loads(BASE.read_text(encoding="utf-8")))


def gravar_base(raw, base):
    base["atualizado"] = coleta_io.agora()
    BASE.write_text(json.dumps(coleta_io._cifra(raw, base)), encoding="utf-8")


def calcular(base, overrides=None, planilhas=None):
    """Mesma regra da extensao: base de roteirizacao manda; sem base, sugere o motorista do CEP numerico mais proximo."""
    overrides = overrides or {}
    G, B = planilhas or (abas(baixar(ID_GERAL)), abas(baixar(ID_BASE)))
    if "GERAL" not in G or "WAYBILL" not in G:
        raise RuntimeError('A COLETA GERAL precisa das abas "GERAL" e "WAYBILL".')
    validos = set(base["motoristas"])
    aba_b = next((l for l in B.values() if l and colunas(l[0], ["motorista"], [], "")["motorista"] >= 0), None) or next(iter(B.values()), [])

    base_id, base_nome, existe_id, existe_nome, refs = {}, {}, set(), set(), []

    def registra(id_, vendedor, mot, cep, manda):
        nome = chave_nome(vendedor)
        if id_:
            existe_id.add(id_)
        if nome:
            existe_nome.add(nome)
        cepn = int(re.sub(r"\D", "", str(cep or "")) or 0)
        if mot and cepn and mot in validos:
            refs.append((cepn, mot, limpo(vendedor)))
        if not mot:
            return
        if id_ and (manda or id_ not in base_id):
            base_id[id_] = mot
        if nome and (manda or nome not in base_nome):
            base_nome[nome] = mot

    if aba_b:
        ib = colunas(aba_b[0], ["id", "vendedor", "motorista", "cep"], ["vendedor", "motorista"], "MAPEAMENTO")
        for l in aba_b[1:]:
            registra(codigo(cel(l, ib["id"])), cel(l, ib["vendedor"]), limpo(cel(l, ib["motorista"])), cel(l, ib["cep"]), False)
    for r in base["sellers"]:   # a base de roteirizacao manda
        registra(r.get("id", ""), r["vendedor"], r.get("motorista", ""), r.get("cep", ""), True)

    geral, wb = G["GERAL"], G["WAYBILL"]
    ig = colunas(geral[0], list(FC)[:-1], ["data", "motorista", "vendedor"], "GERAL")
    iw = colunas(wb[0], ["pacote", "motorista", "vendedor"], ["pacote", "vendedor"], "WAYBILL")
    dia, ultima, linhas = hoje(), "", []
    pega = lambda l, c: limpo(cel(l, ig[c]))
    for l in geral[1:]:
        vendedor = pega(l, "vendedor")
        if not vendedor:
            continue
        d = data_iso(cel(l, ig["data"]))
        ultima = max(ultima, d)
        id_ = codigo(cel(l, ig["id"]))
        linhas.append({
            "data": d, "id": id_, "vendedor": vendedor, "chave": chave_seller(id_, vendedor),
            "base": (id_ and base_id.get(id_)) or base_nome.get(chave_nome(vendedor), ""),
            "novo": not ((id_ and id_ in existe_id) or chave_nome(vendedor) in existe_nome),
            **{c: pega(l, c) for c in ("endereco", "bairro", "cidade", "cep", "regiao", "prioridade")},
        })

    sug = {}
    for g in linhas:
        cep = int(re.sub(r"\D", "", g["cep"]) or 0)
        if g["base"] or not cep or g["chave"] in sug or not refs:
            continue
        c, mot, de = min(refs, key=lambda r: abs(r[0] - cep))
        sug[g["chave"]] = {"motorista": mot, "de": de}

    por_vendedor = {}
    for g in linhas:
        k, atual = chave_nome(g["vendedor"]), por_vendedor.get(chave_nome(g["vendedor"]))
        if not atual or (g["data"] == dia and atual["data"] != dia):
            por_vendedor[k] = g

    sellers = {g["chave"]: dict(g, pacotes=[]) for g in linhas if g["data"] == dia}
    vistos, sem_seller, duplicados = set(), [], 0
    for l in wb[1:]:
        pac = codigo(cel(l, iw["pacote"]))
        if not pac:
            continue
        if pac in vistos:
            duplicados += 1
            continue
        vistos.add(pac)
        vend = limpo(cel(l, iw["vendedor"]))
        g = por_vendedor.get(chave_nome(vend))
        if not g:
            sem_seller.append([pac, vend])
            continue
        sellers.setdefault(g["chave"], dict(g, pacotes=[]))["pacotes"].append(pac)

    for s in sellers.values():
        s["sug"] = sug.get(s["chave"])
        s["motorista"] = overrides.get(s["chave"]) or s["base"] or (s["sug"] or {}).get("motorista", "")
    return {
        "hoje": dia, "ultimaData": ultima, "totalHoje": sum(1 for g in linhas if g["data"] == dia),
        "sellers": list(sellers.values()), "semSeller": sem_seller, "duplicados": duplicados,
        "motoristas": base["motoristas"],
    }


def publico(fc):
    """O que vai para o site: sem a lista de pacotes (o executor recalcula na hora de agir)."""
    s = [{k: v for k, v in x.items() if k != "pacotes"} | {"n": len(x["pacotes"])} for x in fc["sellers"]]
    return {**fc, "sellers": s, "atualizado": coleta_io.agora()}


if __name__ == "__main__":
    raw = coleta_io.chave_dados()
    saida = Path(sys.argv[1] if len(sys.argv) > 1 else "data")
    try:
        fc = publico(calcular(ler_base(raw)))
    except Exception as exc:   # o site mostra o erro no lugar do forecast
        fc = {"erro": str(exc), "hoje": hoje(), "atualizado": coleta_io.agora()}
    (saida / "forecast.json").write_text(json.dumps(coleta_io._cifra(raw, fc)), encoding="utf-8")
    print("forecast:", fc.get("erro") or f'{len(fc["sellers"])} sellers hoje ({fc["hoje"]})')
