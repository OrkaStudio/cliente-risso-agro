# Recursos del PDF del resumen semanal

`../recursos.ts` lleva estos archivos en base64 (Geist Regular, Medium, SemiBold y Bold, y `aurora.jpg`). Si cambia alguno, regenerarlo:

```bash
python3 - <<'PY'
# leer cada archivo de assets/ y escribir `export const <nombre> = () => b('<base64>')` en recursos.ts
PY
```

`aurora.jpg` es el fondo de la tapa (los gradientes de troppero.com) a 800 × 600 px.
