FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    HOST=0.0.0.0

RUN addgroup --system app && adduser --system --ingroup app --no-create-home app

WORKDIR /app
COPY server.py ./server.py
RUN chmod 444 ./server.py

USER app
EXPOSE 8080
CMD ["python", "server.py"]
