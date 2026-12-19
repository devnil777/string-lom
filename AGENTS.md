# AGENTS.md

## Проверка изменений

### Python
```powershell
python -m py_compile server.py
```

### JavaScript (через WSL)
Node.js в Windows не установлен — используйте Node из WSL (установлен через nvm).
В неинтерактивном `wsl -- node` его нет в `PATH`, поэтому вызывайте бинарник явно
или предварительно подключайте `nvm` внутри WSL:

```powershell
$node = '/home/vlad/.nvm/versions/node/v24.19.0/bin/node'
Get-ChildItem src/js/*.js | ForEach-Object {
  wsl -- $node --check "src/js/$($_.Name)"
  if ($LASTEXITCODE -ne 0) { throw "Syntax error: $($_.Name)" }
}
```

Либо внутри WSL:
```bash
source ~/.nvm/nvm.sh
for f in src/js/*.js; do node --check "$f" || exit 1; done
```

Для точечной проверки:
```powershell
wsl -- /home/vlad/.nvm/versions/node/v24.19.0/bin/node --check src/js/llm-client.js
```
