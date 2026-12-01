#!/usr/bin/env python3
"""Parquet de coleta (iMile) -> data/coleta-AAAA-MM.json cifrado + data/coleta-index.json.

Entrada (mesma pasta que o robo de exportacao ja grava):
  "Parquet de <mes> de <ano>.parquet"       data, client_name, seller_id, seller_name, operator, qtd_coletada
  "Parquet hora de <mes> de <ano>.parquet"  data, hora, operator, qtd_coletada   (opcional: alimenta o grafico por hora)

Uso local (pede a senha do usuario admin; a chave dos dados e aberta so em memoria):
  python3 tools/gerar_coleta.py "J:/Meu Drive/PERFOMANCE/2.0 - COLETADO/02 - PARQUET" rmiyahara
Uso no GitHub Actions (chave em segredo, sem senha):
  WC_DATA_KEY=<base64> python3 tools/gerar_coleta.py <pasta> --chave-env
Opcoes: --meses 2026-11 2026-12  (padrao: os 3 ultimos meses encontrados; so eles sao regravados)

Nada em claro vai para o site: so os arquivos cifrados com a mesma chave de data/avisos.json e data/sellers.json.
Formato do arquivo mensal (colunar, com dicionario, para ficar pequeno): ver js/coleta.js.
"""
import argparse, base64, datetime as dt, getpass, json, os, re, sys
from pathlib import Path

import polars as pl
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

MESES = ["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]
MESES_ACENTO = {"março": "marco"}
RAIZ = Path(__file__).resolve().parent.parent
b64 = lambda b: base64.b64encode(b).decode()
u64 = base64.b64decode


def chave_dados(args):
    if args.chave_env:
        k = os.environ.get("WC_DATA_KEY", "")
        if not k:
            sys.exit("ERRO: defina a variavel WC_DATA_KEY.")
        return u64(k)
    D = json.load(open(RAIZ / "data/users.json"))
    u = next((x for x in D["users"] if x["login"] == args.usuario.strip().lower()), None)
    if not u:
        sys.exit("ERRO: usuario nao encontrado em data/users.json.")
    kek = PBKDF2HMAC(hashes.SHA256(), 32, u64(u["salt"]), D["iter"]).derive(getpass.getpass("Senha: ").encode())
    try:
        return AESGCM(kek).decrypt(u64(u["iv"]), u64(u["key"]), None)
    except Exception:
        sys.exit("ERRO: senha incorreta.")


def achar(pasta):
    """{ 'AAAA-MM': (parquet_dia, parquet_hora|None) }"""
    meses = {}
    for p in Path(pasta).glob("Parquet *.parquet"):
        m = re.match(r"Parquet (hora )?de (\w+) de (\d{4})\.parquet$", p.name, re.I)
        if not m:
            continue
        nome = MESES_ACENTO.get(m.group(2).lower(), m.group(2).lower())
        if nome not in MESES:
            continue
        chave = f"{m.group(3)}-{MESES.index(nome) + 1:02d}"
        dia, hora = meses.get(chave, (None, None))
        meses[chave] = (dia, p) if m.group(1) else (p, hora)
    return {k: v for k, v in meses.items() if v[0]}


def indexa(valores):
    """lista de valores -> (dicionario ordenado, indices)"""
    dic = sorted({v for v in valores})
    pos = {v: i for i, v in enumerate(dic)}
    return dic, [pos[v] for v in valores]


def mensal(chave, p_dia, p_hora):
    df = pl.read_parquet(p_dia).select("data", "client_name", "seller_id", "seller_name", "operator", "qtd_coletada")
    df = df.with_columns(pl.col("seller_id").cast(pl.String), pl.col("client_name").fill_null(""), pl.col("operator").fill_null(""), pl.col("seller_name").fill_null("")).sort("data", "seller_id")
    clientes, ic = indexa(df["client_name"].to_list())
    # um seller pode ter nomes diferentes: vale o mais recente
    nomes = dict(zip(df["seller_id"].to_list(), df["seller_name"].to_list()))
    ids = sorted(nomes)
    pos_s = {s: i for i, s in enumerate(ids)}
    ops_dia = df["operator"].to_list()
    hora = None
    if p_hora:
        hora = pl.read_parquet(p_hora).select("data", "hora", "operator", "qtd_coletada").with_columns(pl.col("operator").fill_null("")).sort("data", "hora")
    ops = sorted(set(ops_dia) | (set(hora["operator"].to_list()) if hora is not None else set()))
    pos_o = {o: i for i, o in enumerate(ops)}
    out = {
        "mes": chave,
        "atualizado": dt.datetime.now(dt.timezone(dt.timedelta(hours=-3))).isoformat(timespec="seconds"),
        "dic": {"c": clientes, "s": [[s, nomes[s]] for s in ids], "o": ops},
        "dia": {"d": [d.day for d in df["data"].to_list()], "c": ic, "s": [pos_s[s] for s in df["seller_id"].to_list()], "o": [pos_o[o] for o in ops_dia], "q": df["qtd_coletada"].to_list()},
        "hora": {"d": [], "h": [], "o": [], "q": []},
    }
    if hora is not None:
        out["hora"] = {"d": [d.day for d in hora["data"].to_list()], "h": hora["hora"].to_list(), "o": [pos_o[o] for o in hora["operator"].to_list()], "q": hora["qtd_coletada"].to_list()}
    return out, df.height


def cifra(raw, obj):
    iv = os.urandom(12)
    ct = AESGCM(raw).encrypt(iv, json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode(), None)
    return {"iv": b64(iv), "ct": b64(ct)}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("pasta")
    ap.add_argument("usuario", nargs="?", default="")
    ap.add_argument("--chave-env", action="store_true")
    ap.add_argument("--meses", nargs="*")
    args = ap.parse_args()
    if not args.chave_env and not args.usuario:
        ap.error("informe o usuario (ou use --chave-env).")
    achados = achar(args.pasta)
    if not achados:
        sys.exit("ERRO: nenhum 'Parquet de <mes> de <ano>.parquet' na pasta.")
    alvo = args.meses or sorted(achados)[-3:]
    raw = chave_dados(args)
    saida = RAIZ / "data"
    for m in alvo:
        if m not in achados:
            print(f"aviso: {m} nao encontrado, pulando")
            continue
        obj, n = mensal(m, *achados[m])
        arq = saida / f"coleta-{m}.json"
        arq.write_text(json.dumps(cifra(raw, obj)))
        print(f"{m}: {n} linhas por dia/seller, {len(obj['hora']['d'])} por hora -> {arq.name} ({arq.stat().st_size // 1024} KB)")
    ja = sorted(p.stem[7:] for p in saida.glob("coleta-????-??.json"))
    (saida / "coleta-index.json").write_text(json.dumps({"meses": ja, "atualizado": dt.datetime.now(dt.timezone(dt.timedelta(hours=-3))).isoformat(timespec="seconds")}))
    print("indice:", ", ".join(ja))


if __name__ == "__main__":
    main()
