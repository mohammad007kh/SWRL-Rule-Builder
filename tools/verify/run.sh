#!/usr/bin/env sh
# Builds with Maven (any JDK >= 8) and runs the verifier on a Java 8 runtime:
# Drools 7 / MVEL used by SWRLAPI 2.0.x does not start on Java 17+.
# Set JAVA8 to a Java 8 'java' executable if 'java' on PATH is not Java 8.
set -e
cd "$(dirname "$0")"
mvn -q -B compile dependency:build-classpath -Dmdep.outputFile=target/cp.txt
SEP=":"; case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) SEP=";";; esac
"${JAVA8:-java}" -cp "target/classes${SEP}$(cat target/cp.txt)" Verify generated

# The course Java project uses OWL API 5: check the generated OWL API code also compiles there.
mvn -q -B -f owlapi5/pom.xml compile && echo "OWL API 5.1.9: generated OwlapiGenerated.java compiles"
