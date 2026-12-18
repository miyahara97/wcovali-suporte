"""Regras do cadastro de acessos no robo (acao "usuarios"): login novo nunca sobrescreve, formato do login, ultimo admin."""
import json, sys, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import acoes_imile as A

P = {"iv": "aXY=", "ct": "Y3Q="}
KEY = {"salt": "c2FsdA==", "iv": "aXY=", "key": "a2V5"}
tmp = Path(tempfile.mkdtemp()) / "users.json"
tmp.write_text(json.dumps({"iter": 1, "users": [{"login": "admin", "role": "admin", "active": True, "p": P, **KEY}]}), encoding="utf-8")
A.USERS = tmp
ler = lambda: {u["login"]: u for u in json.loads(tmp.read_text(encoding="utf-8"))["users"]}


def falha(u, trecho):
    try:
        A.acao_usuarios({"set": [u]}, None)
    except ValueError as e:
        assert trecho in str(e), (trecho, str(e))
        return
    raise AssertionError(f"deveria recusar: {u}")


# motorista novo: grava, sem guardar a bandeira "novo"
A.acao_usuarios({"set": [{"login": "Joao.Silva", "role": "motorista", "active": True, "novo": True, "p": P, **KEY}]}, None)
u = ler()["joao.silva"]
assert u["role"] == "motorista" and u["active"] is True and "novo" not in u and u["key"] == "a2V5"

falha({"login": "joao.silva", "role": "motorista", "active": True, "novo": True, "p": P, **KEY}, "ja existe")   # nao sobrescreve a senha de quem ja existe
falha({"login": "a b", "role": "motorista", "active": True, "novo": True, "p": P, **KEY}, "invalido")           # curto demais
falha({"login": "Joao!", "role": "motorista", "active": True, "novo": True, "p": P, **KEY}, "invalido")         # caractere fora do padrao
falha({"login": "x.y.z", "role": "motorista", "active": True, "novo": True, "p": {"iv": "x"}, **KEY}, "invalido")  # perfil cifrado incompleto
falha({"login": "sem.senha", "role": "motorista", "active": True, "novo": True, "p": P}, "sem senha")             # acesso novo exige senha

# desativar e reativar (edicao sem senha) funciona e preserva a senha
A.acao_usuarios({"set": [{"login": "joao.silva", "role": "motorista", "active": False, "p": P}]}, None)
assert ler()["joao.silva"]["active"] is False and ler()["joao.silva"]["key"] == "a2V5"
A.acao_usuarios({"set": [{"login": "joao.silva", "role": "motorista", "active": True, "p": P}]}, None)
assert ler()["joao.silva"]["active"] is True

falha({"login": "admin", "role": "admin", "active": False, "p": P}, "ao menos um admin")                           # nunca sobra sem admin
print("ok")
