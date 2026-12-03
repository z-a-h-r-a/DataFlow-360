FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    DBT_PROFILES_DIR=/app/profiles

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

COPY . .

# Regenerate the deterministic dataset, then build and test the warehouse.
RUN python scripts/generate_raw_data.py \
    && dbt deps \
    && dbt build

CMD ["dbt", "docs", "generate"]
