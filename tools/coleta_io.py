"""Leitura, atualizacao e gravacao dos arquivos mensais cifrados data/coleta-AAAA-MM.json.

Usado pelo robo de exportacao na nuvem (tools/exportar_coleta_nuvem.py). A chave dos dados vem da variavel de
ambiente WC_DATA_KEY (base64) e nunca e gravada em disco. Formato do arquivo (colunar, com dicionario): ver js/coleta.js.
"""
import base64
import datetime as dt
import json
import os
from pathlib import Path

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

FUSO = dt.timezone(dt.timedelta(hours=-3))
b64 = lambda b: base64.b64encode(b).decode()


def agora():
    return dt.datetime.now(FUSO).isoformat(timespec="seconds")


def chave_dados():
    k = os.environ.get("WC_DATA_KEY", "").strip()
    if not k:
        raise SystemExit("ERRO: defina o segredo WC_DATA_KEY (chave dos dados em base64).")
    raw = base64.b64decode(k)
    if len(raw) != 32:
        raise SystemExit("ERRO: WC_DATA_KEY invalida (esperado 32 bytes em base64).")
    return raw


def _abre(raw, o):
    return json.loads(AESGCM(raw).decrypt(base64.b64decode(o["iv"]), base64.b64decode(o["ct"]), None))


def _cifra(raw, obj):
    iv = os.urandom(12)
    ct = AESGCM(raw).encrypt(iv, json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode(), None)
    return {"iv": b64(iv), "ct": b64(ct)}


def ler_mes(raw, arq):
    """-> (linhas_dia, linhas_hora). dia: (dia, cliente, seller_id, seller_nome, operador, q, ultimo_bip_min|None) ; hora: (dia, hora, operador, q)"""
    if not Path(arq).exists():
        return [], []
    m = _abre(raw, json.loads(Path(arq).read_text()))
    dic, d, h = m["dic"], m["dia"], m["hora"]
    u = d.get("u")
    dia = [(d["d"][i], dic["c"][d["c"][i]], dic["s"][d["s"][i]][0], dic["s"][d["s"][i]][1], dic["o"][d["o"][i]], d["q"][i], u[i] if u else None) for i in range(len(d["d"]))]
    hora = [(h["d"][i], h["h"][i], dic["o"][h["o"][i]], h["q"][i]) for i in range(len(h["d"]))]
    return dia, hora


def gravar_mes(raw, arq, mes, dia, hora):
    clientes = sorted({r[1] for r in dia})
    nomes = {}
    for r in dia:
        nomes[r[2]] = r[3]                      # vale o nome mais recente do seller
    ids = sorted(nomes)
    ops = sorted({r[4] for r in dia} | {r[2] for r in hora})
    pc, ps, po = ({v: i for i, v in enumerate(x)} for x in (clientes, ids, ops))
    dia = sorted(dia, key=lambda r: (r[0], r[2], r[4], r[1]))
    hora = sorted(hora, key=lambda r: (r[0], r[1], r[2]))
    obj = {
        "mes": mes, "atualizado": agora(),
        "dic": {"c": clientes, "s": [[s, nomes[s]] for s in ids], "o": ops},
        "dia": {"d": [r[0] for r in dia], "c": [pc[r[1]] for r in dia], "s": [ps[r[2]] for r in dia], "o": [po[r[4]] for r in dia], "q": [r[5] for r in dia], "u": [r[6] for r in dia]},
        "hora": {"d": [r[0] for r in hora], "h": [r[1] for r in hora], "o": [po[r[2]] for r in hora], "q": [r[3] for r in hora]},
    }
    tmp = Path(str(arq) + ".tmp")
    tmp.write_text(json.dumps(_cifra(raw, obj)))
    os.replace(tmp, arq)                         # troca atomica: nunca fica arquivo pela metade


def agregar(registros):
    """registros do iMile (tuplas na ordem waybill, scan time, cod cliente, cliente, seller id, seller, estacao, operador)
    -> (linhas_dia sem a data, com o minuto do ultimo bip ; linhas_hora sem a data)"""
    por_dia, por_hora, ultimo = {}, {}, {}
    for r in registros:
        k = (r[3], str(r[4]), r[5], r[7])
        por_dia[k] = por_dia.get(k, 0) + 1
        try:
            h = int(r[1][11:13])
            ultimo[k] = max(ultimo.get(k, 0), h * 60 + int(r[1][14:16]))
        except ValueError:
            continue
        kh = (h, r[7])
        por_hora[kh] = por_hora.get(kh, 0) + 1
    return [(c, s, n, o, q, ultimo.get((c, s, n, o))) for (c, s, n, o), q in por_dia.items()], [(h, o, q) for (h, o), q in por_hora.items()]


def aplicar_dia(raw, pasta, data, registros):
    """Troca as linhas de `data` pelas novas (reexportar um dia nao duplica) e regrava o arquivo do mes."""
    mes = f"{data:%Y-%m}"
    arq = Path(pasta) / f"coleta-{mes}.json"
    dia, hora = ler_mes(raw, arq)
    dia = [r for r in dia if r[0] != data.day]
    hora = [r for r in hora if r[0] != data.day]
    novo_dia, novo_hora = agregar(registros)
    dia += [(data.day,) + r for r in novo_dia]
    hora += [(data.day,) + r for r in novo_hora]
    Path(pasta).mkdir(parents=True, exist_ok=True)
    gravar_mes(raw, arq, mes, dia, hora)
    return len(novo_dia)


def dia_tem_dados(raw, pasta, data):
    dia, _ = ler_mes(raw, Path(pasta) / f"coleta-{data:%Y-%m}.json")
    return any(r[0] == data.day for r in dia)


def atualizar_indice(pasta, raw=None, falhas=None, resolvidos=None):
    pasta = Path(pasta)
    meses = sorted(p.stem[7:] for p in pasta.glob("coleta-????-??.json"))
    dias = []
    if raw is not None:
        for m in meses:
            linhas, _ = ler_mes(raw, pasta / f"coleta-{m}.json")
            dias += [f"{m}-{d:02d}" for d in sorted({r[0] for r in linhas})]
    anteriores, sucesso = [], None
    arq = pasta / "coleta-index.json"
    if arq.exists():
        try:
            velho = json.loads(arq.read_text())
            anteriores, sucesso = velho.get("falhas", []), velho.get("sucesso")
        except ValueError:
            anteriores = []
    if raw is not None and not falhas:
        sucesso = agora()
    pendentes = sorted((set(falhas or []) | set(anteriores)) - set(dias) - set(resolvidos or []))
    faltando = []
    if dias:
        com_dados, d, fim = set(dias), dt.date.fromisoformat(dias[0]), dt.date.fromisoformat(dias[-1])
        while d <= fim:
            if d.weekday() != 6 and d.isoformat() not in com_dados:
                faltando.append(d.isoformat())
            d += dt.timedelta(days=1)
    arq.write_text(json.dumps({"meses": meses, "atualizado": agora(), "primeiro_dia": dias[0] if dias else None, "ultimo_dia": dias[-1] if dias else None, "falhas": pendentes, "faltando": faltando, "sucesso": sucesso}))
    return meses
