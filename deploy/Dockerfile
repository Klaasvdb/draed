FROM python:3.13-slim
COPY server/draed.py /app/server/draed.py
COPY index.html /app/web/index.html
COPY src /app/web/src
COPY voorbeeld /app/web/voorbeeld
ENV DRAED_WEB=/app/web DRAED_DATA=/data PYTHONDONTWRITEBYTECODE=1
USER 99:100
EXPOSE 8000
HEALTHCHECK --interval=60s --timeout=5s --start-period=20s --start-interval=2s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/gezond')"
CMD ["python", "-u", "/app/server/draed.py"]
