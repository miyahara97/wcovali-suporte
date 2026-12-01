#!/usr/bin/env python3
"""Mostra a chave dos dados (base64) para guardar como segredo WC_DATA_KEY no GitHub. Rode so no seu computador.

Uso:  python3 tools/chave_dados.py rmiyahara --copiar     (copia a chave para a area de transferencia, sem mostrar)
      python3 tools/chave_dados.py rmiyahara             (mostra a chave na tela)
Pede a senha do usuario admin. NAO cole a chave em chat, e-mail ou arquivo: so no campo "Secret" do GitHub.
Quem tem esta chave abre todos os arquivos cifrados de /data."""
import base64, getpass, json, shutil, subprocess, sys
from pathlib import Path
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

u64 = base64.b64decode
D = json.load(open(Path(__file__).resolve().parent.parent / "data/users.json"))
args = [a for a in sys.argv[1:] if not a.startswith("--")]
u = next((x for x in D["users"] if x["login"] == (args[0] if args else "").strip().lower() and x["role"] == "admin"), None)
if not u:
    sys.exit("Uso: python3 tools/chave_dados.py <usuario admin>")
kek = PBKDF2HMAC(hashes.SHA256(), 32, u64(u["salt"]), D["iter"]).derive(getpass.getpass("Senha: ").encode())
try:
    chave = base64.b64encode(AESGCM(kek).decrypt(u64(u["iv"]), u64(u["key"]), None)).decode()
except Exception:
    sys.exit("Senha incorreta.")
if "--copiar" in sys.argv:
    cmd = next((c for c in (["clip"], ["pbcopy"], ["xclip", "-selection", "clipboard"], ["wl-copy"]) if shutil.which(c[0])), None)
    if cmd:
        subprocess.run(cmd, input=chave.encode(), check=True)
        sys.exit("Chave copiada. Cole (Ctrl+V) no campo do segredo WC_DATA_KEY do GitHub e depois copie outra coisa para limpar a area de transferencia.")
    print("Aviso: sem programa de area de transferencia; mostrando na tela.", file=sys.stderr)
print(chave)
