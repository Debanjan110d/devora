FROM python:3.12-slim
WORKDIR /app
COPY pyproject.toml ./
COPY duopulse_ai ./duopulse_ai
RUN pip install --no-cache-dir .
EXPOSE 8090
CMD ["uvicorn", "duopulse_ai.main:app", "--host", "0.0.0.0", "--port", "8090"]
