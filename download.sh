set -eu
mkdir -p raw
base=https://ckan0.cf.opendata.inter.prod-toronto.ca
curl -fSL "$base/datastore/dump/ad296ebf-fca6-4e67-b3ce-48040a20e6cd" -o raw/roads.csv
curl -fSL "$base/dataset/8c233bc2-1879-44ff-a0e4-9b69a9032c54/resource/0c4aa89c-ec26-45f7-86a1-eee89e9e3fb1/download/parking-tickets-2025.zip" -o raw/tickets.zip
curl -fSL "https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/8c233bc2-1879-44ff-a0e4-9b69a9032c54/resource/3263cbd6-39f8-46c9-8ca6-bd8ffc730157/download/parking-tickets-2024.zip" -o raw/2024.zip
curl -fSL "https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/8c233bc2-1879-44ff-a0e4-9b69a9032c54/resource/95b34a0c-3403-4075-aa37-e9a91c4d4f29/download/parking-tickets-2023.zip" -o raw/2023.zip
curl -fSL "https://ckan0.cf.opendata.inter.prod-toronto.ca/dataset/8c233bc2-1879-44ff-a0e4-9b69a9032c54/resource/a0586d31-675e-4669-bcd7-b96325bfdf32/download/parking-tickets-2022.zip" -o raw/2022.zip
mkdir -p public
python3 ingest.py
