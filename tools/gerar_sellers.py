#!/usr/bin/env python3
"""Planilha normalizada de sellers -> data/sellers.json cifrado (mesmo esquema de /data/avisos.json).
Uso: python3 tools/gerar_sellers.py tools/_privado/WCOLLI_SELLERS_NORMALIZADO.xlsx rmiyahara
Pede a senha do usuario (admin). A planilha/JSON em claro NUNCA vao para o site: so o arquivo cifrado."""
import sys,json,base64,os,getpass,openpyxl
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC
from cryptography.hazmat.primitives import hashes
xlsx,login=sys.argv[1],sys.argv[2].strip().lower()
b64=lambda b:base64.b64encode(b).decode();u64=base64.b64decode
D=json.load(open('data/users.json'));u=next(x for x in D['users'] if x['login']==login)
pw=getpass.getpass('Senha: ')
kek=PBKDF2HMAC(hashes.SHA256(),32,u64(u['salt']),D['iter']).derive(pw.encode())
raw=AESGCM(kek).decrypt(u64(u['iv']),u64(u['key']),None)
ws=openpyxl.load_workbook(xlsx).worksheets[0]
rows=[]
for r in ws.iter_rows(min_row=2,values_only=True):
    pt=lambda s:str(s or '').split(' | ')[0]
    rows.append([str(r[0]),r[1],r[2],r[3] or '',r[4],r[5],r[7],r[8],pt(r[9]),str(r[10]).replace('WCL - ',''),r[14],r[15],r[16] or ''])
payload={'cols':['id','vendedor','endereco','compl','cidade','bairro','cep','regiao','prioridade','motorista','score','qualidade','alertas'],'rows':rows,'atualizado':__import__('datetime').date.today().isoformat()}
iv=os.urandom(12);ct=AESGCM(raw).encrypt(iv,json.dumps(payload,ensure_ascii=False,separators=(',',':')).encode(),None)
json.dump({'iv':b64(iv),'ct':b64(ct)},open('data/sellers.json','w'))
print(len(rows),'sellers cifrados em data/sellers.json')
