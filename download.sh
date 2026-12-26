set -eu
mkdir -p raw
base=https://ckan0.cf.opendata.inter.prod-toronto.ca
curl -fSL "$base/datastore/dump/ad296ebf-fca6-4e67-b3ce-48040a20e6cd" -o raw/roads.csv
curl -fSL "$base/dataset/8c233bc2-1879-44ff-a0e4-9b69a9032c54/resource/0c4aa89c-ec26-45f7-86a1-eee89e9e3fb1/download/parking-tickets-2025.zip" -o raw/tickets.zip
mkdir -p public
python3 ingest.py
