# 데모 샘플 라이선스

이 폴더는 데모 앱의 "샘플로 해 보기" 가 받는 파일이다(`demo/intake/samples.ts`). 저장소의 MIT 라이선스가 아니라
아래 원본의 조건을 따른다. 파일은 [labeling.cvp.run](https://labeling.cvp.run) 의 공식 데이터셋과 같고, 원본
CSV 를 Parquet 로 바꿨다. 미리보기 그림(`thumb.png`)은 첫 채널을 그린 것이다. 라벨 파일(`occupancy/occupancy.cvp.json`)은
원본의 `Occupancy` 열(재실 0 · 1)을 구간으로 묶은 것을 `scripts/official-cvp.mjs` 로 CVP 로 바꾼 것이다.

## UCI Occupancy Detection (`occupancy/`)

- 라이선스: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 출처 표기: Candanedo, L. (2016). Occupancy Detection [Dataset]. UCI Machine Learning Repository.
  https://doi.org/10.24432/C5X01N
- 출처: <https://archive.ics.uci.edu/dataset/357/occupancy+detection>
- 원본 파일: <https://archive.ics.uci.edu/static/public/357/occupancy+detection.zip>

## UCI Appliances Energy Prediction (`appliances-energy/`)

- 라이선스: [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- 출처 표기: Candanedo, L. (2017). Appliances Energy Prediction [Dataset]. UCI Machine Learning Repository.
  https://doi.org/10.24432/C5VC8G
- 출처: <https://archive.ics.uci.edu/dataset/374/appliances+energy+prediction>
- 원본 파일: <https://archive.ics.uci.edu/static/public/374/appliances+energy+prediction.zip>
