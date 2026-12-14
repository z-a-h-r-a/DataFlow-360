FROM apache/spark:3.5.3

USER root

RUN python3 -m pip install --no-cache-dir "psycopg2-binary==2.9.10"

RUN set -eux; \
    cd /opt/spark/jars; \
    curl -fsSL -O https://repo1.maven.org/maven2/org/apache/spark/spark-sql-kafka-0-10_2.12/3.5.3/spark-sql-kafka-0-10_2.12-3.5.3.jar; \
    curl -fsSL -O https://repo1.maven.org/maven2/org/apache/spark/spark-token-provider-kafka-0-10_2.12/3.5.3/spark-token-provider-kafka-0-10_2.12-3.5.3.jar; \
    curl -fsSL -O https://repo1.maven.org/maven2/org/apache/kafka/kafka-clients/3.4.1/kafka-clients-3.4.1.jar; \
    curl -fsSL -O https://repo1.maven.org/maven2/org/apache/commons/commons-pool2/2.11.1/commons-pool2-2.11.1.jar

WORKDIR /app
COPY streaming_job.py /app/streaming_job.py

ENV PYSPARK_PYTHON=python3
ENV SPARK_HOME=/opt/spark

ENTRYPOINT ["/opt/spark/bin/spark-submit", \
    "--master", "local[2]", \
    "--driver-memory", "1g", \
    "--conf", "spark.sql.shuffle.partitions=4", \
    "--conf", "spark.ui.bindAddress=0.0.0.0", \
    "/app/streaming_job.py"]
