# Serveur permanent des alertes (voir tools/server.py). Sur Railway : « Deploy from GitHub repo », puis la variable VAPID_PRIVATE_KEY.
FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir pywebpush==2.0.3
COPY push.json ./
COPY tools/ tools/
ENV PYTHONUNBUFFERED=1
CMD ["python", "tools/server.py"]
