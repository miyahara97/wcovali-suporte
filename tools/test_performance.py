import tempfile
from datetime import date, timedelta
from pathlib import Path

import performance as p

D = "2026-12-08"
SELLER = ["1", "A", "m", "", "", "", "TIKTOK"]


def central(motivo="", hora="10:00:00", declarado="10", estacao="", motorista=""):
    return ["First Mile" if motivo else "", motivo, f"{D} {hora}" if motivo else "", declarado, estacao, motorista]


def test_regras():
    sellers = [SELLER, ["2", "B", "m", "", "", "", "TIKTOK"], ["3", "C", "m", "", "", "", "KWAI"], ["4", "D", "m", "", "", "", "TIKTOK"]]
    casos = [
        ("ok", 0, None, p.COL, p.COLETADO),
        ("tarde", 1, None, p.PEN, p.SEM_CONSULTA),
        ("fechada", 1, central("local fechado"), p.JUS, "Loja Fechada"),
        ("noite", 3, central("local fechado", "20:00:00"), p.PEN, p.FORA_HORA),
        ("noite_visitado", 0, central("local fechado", "20:00:00"), p.JUS, "Loja Fechada"),
        ("estouro", 1, central("pr064601"), p.PEN, "Estouro"),
        ("cancelado", 1, central(declarado=""), p.JUS, p.CANCELADO),
        ("drop", 1, central(estacao="DROP X"), p.COL, p.DROP),
        ("terceiro", 1, central(motorista="ABC - Joao"), p.COL, "Coletado por ABC"),
        ("miss", 1, central(estacao="DS OUTRA", motorista="WCL - Ze"), p.JUS, p.MISS),
        ("rota", 1, central(), p.PEN, p.EM_ROTA),
        ("kwai", 2, central(), p.JUS, "KWAI - Erro na ocorrência"),
        ("nada", 1, None, p.PEN, p.SEM_CONSULTA),
    ]
    bipes = {"ok": (D, "09:00", "op"), "tarde": ("2026-12-09", "09:00", "op")}
    linhas = p.classificar(D, sellers, [c[0] for c in casos], [c[1] for c in casos], {c[0]: c[2] for c in casos if c[2]}, bipes)
    for caso, linha in zip(casos, linhas):
        assert (linha[0], linha[1]) == (caso[3], caso[4]), (caso[0], linha)


def test_motorista():
    bip = (D, "09:00", "bipou")
    depois, antes = f"{D}T10:00:00", f"{D}T08:00:00"
    c = lambda nome, quando: ["", "", "", "1", "", nome, quando]
    assert p.motorista(c("central", depois), bip, "atrib") == "central"
    assert p.motorista(c("central", antes), bip, "atrib") == "bipou"
    assert p.motorista(c("ocorrencia", antes), None, "atrib") == "ocorrencia"
    assert p.motorista(c("", depois), None, "atrib") == "atrib"
    assert p.motorista(None, (D, "09:00", "System"), "atrib") == "atrib"


def test_preserva_ocorrencia_do_dia():
    snap = {"c": {"a": ["First Mile", "pr064601", f"{D} 10:00:00", "1", "", "", "x"]}}
    p.guardar_consulta(snap, D, "a", ["", "", "", "1", "", "novo", "y"])
    assert snap["c"]["a"] == ["First Mile", "pr064601", f"{D} 10:00:00", "1", "", "novo", "y"]


def test_lote_cortado():
    import exportar_coleta_nuvem as ex
    import json as j

    class Cdp:
        def avaliar(self, expressao, **kw):
            pedidos = j.loads(j.loads(expressao.split("body: ")[1].split(",\n")[0]))["waybillNos"]
            tamanhos.append(len(pedidos))
            corpo = {"status": "success", "resultObject": {"results": [{"waybillNo": w, "customerDeclaredValue": 1} for w in pedidos[:40] if w != "sumido"]}}
            return {"http": 200, "gz": False, "dados": j.dumps(corpo)}

    tamanhos = []
    lote = [str(i) for i in range(100)] + ["sumido"]
    achados = ex.consultar_central(type("S", (), {"cdp": Cdp()})(), lote)
    assert len(achados) == 100 and "sumido" not in achados and tamanhos == [101, 61, 21, 1], (len(achados), tamanhos)


def test_ciclo():
    raw, dia = bytes(32), p.fc.hoje()
    amanha = date.fromisoformat(dia) + timedelta(days=1)
    bip = lambda wb, d, sid: (wb, f"{d} 09:00:00", "", "KWAI", sid, "S", "DS", "op")
    with tempfile.TemporaryDirectory() as pasta:
        arq = Path(pasta) / f"forecast-{dia}.json"
        p.gravar(raw, arq, {"sellers": [SELLER], "wb": ["a", "b", "c"], "s": [0, 0, 0], "c": {}})
        p.guardar_bipes(raw, pasta, date.fromisoformat(dia), [bip("a", dia, "1"), bip("z", dia, "9")])
        pedidos = []

        def consulta(lote):
            pedidos.append(sorted(lote))
            return {"b": ["First Mile", "local fechado", f"{dia} 10:00:00", "1", "", ""], "c": ["", "", "", "1", "", ""]}

        p.atualizar(raw, pasta, consulta, lambda m: None)
        r = p.ler(raw, Path(pasta) / f"perf-{dia}.json")
        assert sorted((g[2], g[-1]) for g in r["g"]) == [(p.COLETADO, 1), (p.EM_ROTA, 1), ("Loja Fechada", 1)], r["g"]
        assert r["fora"] == [["9", "S", "KWAI", "op", 1]], r["fora"]
        assert r["coleta"] == "09:00" and [g[6] for g in r["g"] if g[2] == p.COLETADO] == ["Não"], r
        assert p.descarga(p.COL, ["", "", "", "1", "DS", "", "x"]) == "Sim" and p.descarga(p.ATR, ["", "", "", "1", "", "", "x"]) == "Não"
        assert [g[4] for g in r["g"] if g[2] == p.COLETADO] == ["op"], r["g"]
        p.guardar_bipes(raw, pasta, amanha, [bip("c", amanha, "1")])
        p.atualizar(raw, pasta, consulta, lambda m: None)
        assert pedidos == [["a", "b", "c"], ["a", "c"]], pedidos
        r = p.ler(raw, Path(pasta) / f"perf-{dia}.json")
        assert any(g[1] == p.PEN and g[5] == amanha.isoformat() for g in r["g"]), r["g"]

        def quebra(lote):
            raise RuntimeError("x")

        p.gravar(raw, arq, {"sellers": [SELLER], "wb": ["q"], "s": [0], "c": {}})
        p.atualizar(raw, pasta, quebra, lambda m: None)
        assert p.ler_indice(pasta)["falhas"] == {dia: ["central"]}


def test_fechamento():
    raw, hoje = bytes(32), date.fromisoformat(p.fc.hoje())
    ontem = (hoje - timedelta(days=1)).isoformat()
    with tempfile.TemporaryDirectory() as pasta:
        arq = Path(pasta) / f"forecast-{ontem}.json"
        p.gravar(raw, arq, {"sellers": [SELLER], "wb": ["a", "b"], "s": [0, 0], "c": {}})
        resposta = ["", "", "", "1", "", ""]
        consulta = lambda lote: {wb: resposta for wb in lote}
        p.atualizar(raw, pasta, None, lambda m: None, [ontem])
        assert "final" not in p.ler(raw, arq)
        p.atualizar(raw, pasta, consulta, lambda m: None, [ontem])
        assert [f[0] for f in p.ler(raw, arq)["final"]] == [p.PEN, p.PEN]
        p.gravar(raw, Path(pasta) / f"bipes-{hoje.isoformat()}.json", {"a": ["09:00", "op", "1", "S", "KWAI"]})
        resposta = ["", "", "", "", "DS", ""]
        p.atualizar(raw, pasta, consulta, lambda m: None)
        r = p.ler(raw, Path(pasta) / f"perf-{ontem}.json")
        assert sorted((g[1], g[2], g[5] or "") for g in r["g"]) == [(p.PEN, p.EM_ROTA, ""), (p.PEN, p.EM_ROTA, hoje.isoformat())], r["g"]


if __name__ == "__main__":
    test_regras()
    test_motorista()
    test_preserva_ocorrencia_do_dia()
    test_lote_cortado()
    test_ciclo()
    test_fechamento()
    print("ok")
