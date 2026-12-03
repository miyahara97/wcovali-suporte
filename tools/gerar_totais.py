"""Totais públicos (sem senha) de 01/11/2026 até hoje: decifra os meses em dados/ e grava só somas em <saida>/totais.json.
Sai o total por dia e, por pedido do dono, pacotes por motorista (operador do bip) por dia. Nada de seller ou cliente. Uso: WC_DATA_KEY=... python tools/gerar_totais.py dados _site/data"""
import datetime as dt, json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from coleta_io import FUSO, agora, chave_dados, ler_mes

INICIO, TARIFA = dt.date(2026, 11, 1), 0.5   # TARIFA igual a js/config.js


def totais(linhas_por_mes, hoje):
    por_dia, mot = {}, {}
    for mes, dia in linhas_por_mes:
        for r in dia:
            d = f"{mes}-{r[0]:02d}"
            if INICIO.isoformat() <= d <= hoje.isoformat():
                por_dia[d] = por_dia.get(d, 0) + r[5]
                nome = 'WCL' + r[4][3:] if r[4].startswith('CWL') else r[4]   # CWL e WCL sao o mesmo motorista
                m = mot.setdefault(nome, {})
                m[d] = m.get(d, 0) + r[5]
    pac = sum(por_dia.values())
    return {"de": INICIO.isoformat(), "ate": hoje.isoformat(), "atualizado": agora(), "pacotes": pac,
            "receita": round(pac * TARIFA, 2), "dias_com_dados": len(por_dia), "por_dia": dict(sorted(por_dia.items())),
            "motoristas": {k: dict(sorted(v.items())) for k, v in sorted(mot.items())}}


if __name__ == "__main__":
    origem, saida = Path(sys.argv[1]), Path(sys.argv[2])
    raw, hoje = chave_dados(), dt.datetime.now(FUSO).date()
    meses = []
    for arq in sorted(origem.glob("coleta-2*.json")):
        mes = arq.stem[7:]
        if mes >= INICIO.strftime("%Y-%m"):
            meses.append((mes, ler_mes(raw, arq)[0]))
    t = totais(meses, hoje)
    idx = origem / "coleta-index.json"
    if idx.exists():
        i = json.loads(idx.read_text())
        t["faltando"], t["falhas"] = i.get("faltando", []), i.get("falhas", [])
    (saida / "totais.json").write_text(json.dumps(t, ensure_ascii=False))
    print("totais:", t["pacotes"], "pacotes em", t["dias_com_dados"], "dias")
