# GroNetz – lokale Verbindungsprobe

Die GroCode-Probe funktioniert ohne JavaScript. Den [Originalinterpreter](https://github.com/dcgrosi/GroTeckMathe/blob/866d6faf1e1a5d385297dd213b69db0aa292b2e8/GroCode/grocode-interpreter-2026-12-09.py) separat als interpreter.py ablegen und mit Python 3.11+ ausführen.

```
python3 probe.py interpreter.py
```

GroNetz.gro entscheidet über SENDEN, WARTEN und ENDE. Python übernimmt die lokale HTTP-Verbindung. Acht Zustände und zwei Mittelwertfälle werden direkt geprüft. Eine Verbindung auf 127.0.0.1 mit dynamischem Port prüft Begrüßung, zwei Pings und Ende. Der Rückstau wird per Zustandsprobe simuliert.

## Paarprobe mit DenKi

Den [Durchlass](https://github.com/dcgrosi/GroTeckMathe/blob/866d6faf1e1a5d385297dd213b69db0aa292b2e8/GroCode/GroDenKiModulwahl08.gro) als GroDenKiModulwahl08.gro neben den Originalinterpreter legen. Bei vorhandenem GroTeckMathe-Checkout genügt folgender Aufruf aus GroNetz.

```
python3 paarprobe.py ../GroTeckMathe/GroCode/grocode-interpreter-2026-12-09.py
```

- [Unterschied und Bezug](https://github.com/dcgrosi/GroTeckMathe/blob/866d6faf1e1a5d385297dd213b69db0aa292b2e8/Millennium/GroGrundbausteine.md) → Die Nummer ordnet die Antwort zu. Erst danach werden die beiden Werte geprüft.
- [Paarmodell](https://github.com/dcgrosi/GroTeckMathe/blob/866d6faf1e1a5d385297dd213b69db0aa292b2e8/GroPaarmodell.lean) → Für alle 81 Paare geht (a,b) auf (b,a+b) modulo 9. Die 9 vertritt die Restklasse 0. GroCode berechnet vorwärts per Addition und rückwärts per Differenz. Python vergleicht unabhängig mit Modulo.
- Der Durchlass wird vor dem Verbindungsaufbau geprüft. 31 gesperrte Fälle, eine Freigabe und ein Typfehler. Der lokale Test nutzt anschließend 81 Einzelverbindungen mit vorgegebenen Freigaben.
- Nach 24 Schritten ab (2,3) passt der Inhalt von Antwort 1 wieder zu Anfrage 25. Die Gegenprobe verwirft die alte Nummer sowie falsche Übergabe, Rechenfehler, Bereichs- und Typfehler.

Die Nummer gilt innerhalb eines Laufs. Keine Authentifizierung, keine dauerhafte Duplikaterkennung. Die Probe prüft das Verhalten, ohne Lean neu zu kompilieren.

## Separater Node-Vergleich unter Linux

Mit Node 24 erst `node --test metrics.test.js`, dann bei Bedarf `node server.js` starten. Ein Worker lauscht auf 127.0.0.1:8888. Strg+C beendet den Lauf. CSV-Dateien entstehen im Arbeitsverzeichnis. Fehlende Worker-Antworten nach 800 ms oder keine Worker führen zum Überspringen der Messung. Leere Tickreihen ergeben NaN. Mittelwert und 90. Perzentil beziehen sich auf alle erfassten Ticks. Keine automatische Wiederherstellung ausgefallener Worker. Keine Lastfreigabe.

## Historische Dokumentation des Originals

Die folgenden Angaben zu Betriebssystem, Kosten und externen Tests sind historisch. Die lokale Variante ist dafür nicht eingerichtet.

# Node.js test for 1M HTTP Comet connections

This is the server part of my test of 1M concurrent connections on Node.js server.
Client part is [ec2-fleet](https://github.com/ashtuchkin/ec2-fleet) and uses Amazon Web Services.

If you can read Russian, see [habrahabr article](http://habrahabr.ru/post/123154/) for more details.

See some graphs below.

## How it looks like

<img src="http://habrastorage.org/storage2/9b1/772/d42/9b1772d4272f590fc657153a60a01f2a.png"/>

## Reproducing the test

**Prerequisites:**
 1. Dedicated server on your favorite hosting with >=16Gb RAM and >=8 cores, external IP.
 2. AWS account with 1 dollar. We will use 40 micro instances ($0.02/hr) for 1 hour.

**Steps:**
 1. Prepare server.
   1. Install fresh Ubuntu 12.04.
   1. Increase limit on open file descriptors: write ```* - nofile 1048576``` to ```/etc/security/limits.conf```. Reboot.
   1. ```git clone git://github.com/ashtuchkin/node-millenium.git``` and run ```node server.js```. Leave this terminal open.
 1. Set up AWS and ec2-fleet.
   1. Open EC2 control panel of your AWS account https://console.aws.amazon.com/ec2/home
   1. Choose 3 regions where you will launch client instances in. In each of them, go to Security Groups, 
      choose 'default', go to tab 'Inbound' at the bottom, add custom TCP rule: port ```8889```, source ```0.0.0.0/0```. 
      Dont forget to 'Apply Rule Changes'.
   1. On your laptop, ```git clone git://github.com/ashtuchkin/ec2-fleet.git```. Edit file ```aws-config.json``` to add your [AWS security keys](https://portal.aws.amazon.com/gp/aws/securityCredentials) and regions you've chosen.
 1. Start test.
   1. In separate terminal, issue ```./aws.js status```. This will give you an overview of all instances in all regions. Leave this open too.
   1. Start 40 instances in AWS: ```./aws.js start 40```. Wait ~2 minutes while they are starting.
   1. Target them to your server: ```./aws.js set ip <ip of your server>```.
   1. Gradually increase (in steps of ~2500-5000) the number of connections each instance makes to the server ```./aws.js set n <number of connections>``` until you reach maximum of ```25000``` connections.
   1. Go have a beer. You have a server with 1 million connections (40*25k).
   1. Gradually decrease the number of connections (same steps).
   1. Terminate all aws instances that we started (if you had other instances running, they are not touched): ```./aws.js stop all```
   1. Get log from server to make pretty graphs.

## Test: node server.js

Dotted line - connection count, with maximum at 1 million.

<img src="http://s3-eu-west-1.amazonaws.com/habr1/log1mem-eng.png"/>
<img src="http://s3-eu-west-1.amazonaws.com/habr1/log1cpu-eng1.png"/>

## Test: node --nouse-idle-notification server.js
<img src="http://s3-eu-west-1.amazonaws.com/habr1/log2mem-eng.png"/>
<img src="http://s3-eu-west-1.amazonaws.com/habr1/log2cpu-eng.png"/>

## Test: node --nouse-idle-notification server.js (2 times)
<img src="http://s3-eu-west-1.amazonaws.com/habr1/log4mem-eng.png"/>
<img src="http://s3-eu-west-1.amazonaws.com/habr1/log4cpu-eng.png"/>

## Test: node --nouse-idle-notification --expose-gc server.js
(Garbage collector is manually called every minute)
<img src="http://s3-eu-west-1.amazonaws.com/habr1/log4mem-eng2.png"/>
<img src="http://s3-eu-west-1.amazonaws.com/habr1/log4cpu-eng2.png"/>


## License: MIT