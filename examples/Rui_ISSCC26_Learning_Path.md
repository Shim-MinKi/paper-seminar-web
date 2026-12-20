# A 1ppm/°C and ±0.066% 3σ Accuracy Bandgap Reference with Temperature-Adaptive PTAT Scaling – 학습 경로
> 생성: Paper → Seminar 웹 v0.10 · 모델 gemini-3.8-flash · 2026-12-20 (AI 초안 · 숫자+단위 35개 원문 대조, 자동 수정 2개 · 표·그림 안의 값 6개와 그림 번호는 원문 확인)
**저자:** Jiaqing Rui, Liangjian Lyu, Yuting Wan, Kexin Shan, Wenxian Gu, C.-J. Richard Shi, Xing Wu / **출판처:** IEEE International Solid-State Circuits Conference (ISSCC), Session 4.5, pp. 84-86 / **연도:** 2026 / **DOI:** 10.1109/ISSCC49663.2026.11409143
> 쪽 표기 (p.N)는 PDF 쪽 번호다.

## 1. 논문 한눈에
- **문제:** 기존 BGR의 온도 보상 기법 중 piecewise compensation은 구간별 공정 변동 및 미스매치로 인한 오차를 없애려면 segment 단위 트리밍이 필요해 비용이 증가한다 (p.1). 곡률 보상(curvature compensation) 기법은 보상 항이 추가적인 offset을 발생시키며, MOSFET 비선형성을 이용할 경우 0 K에서 0이 아닌 문턱전압이 도입되고 캐리어 이동도의 곡률 특성이 특정 공정에 종속되어 다른 공정 적용이 제한된다 (p.1).
- **핵심 아이디어:** BGR 코어에 존재하는 V_PTAT (V_T * ln(N))를 이용하여 0 K에서 0이 되는 특성을 통해 offset 오차를 유입시키지 않는 비선형 PTAT 전압을 생성한다 (p.1). 듀티 사이클 제어 저항(DCR)을 사용하여 온도에 선형적으로 비례하는 증폭 계수 alpha(T)를 구현함으로써 V_CTAT의 2차 곡률 성분을 공정 독립적으로 상쇄한다 (p.1).
- **결과:** 0.18 μm CMOS 공정에서 0.068 mm2 면적으로 제작되었으며, 1.8 V 공급 전압에서 15 μA의 전류를 소비한다 (p.1). 1점 트리밍 후 평균 온도 계수 1.86 ppm/°C 및 3σ/μ 전압 정확도 ±0.042%를 달성하였고, 2점 트리밍 후 최적 온도 계수 0.51 ppm/°C, 평균 온도 계수 1.02 ppm/°C, 3σ/μ 전압 정확도 ±0.066%를 달성하였다 (p.1, p.3).

**핵심 기여**
1. 0 K에서 오프셋을 유입하지 않는 온도 적응형 DCR 기반 비선형 PTAT 전압 scaling 및 곡률 보상 기법 제시 (p.1, p.2)
2. 램프 신호와 k*V_PTAT의 비교를 통해 온도에 선형적인 듀티 사이클 신호 CLK_DCR을 생성하는 클록 발생기 구현 (p.1, p.2)
3. 1차 선형 항(R_S)과 2차 곡률 항(R_R)을 독립적으로 캘리브레이션할 수 있는 2개의 RDAC 및 단일 파라미터 1점/2점 트리밍 기법 구현 (p.1, p.3)

## 2. 배경지식 — 이 논문을 읽기 전에

### 2.1 BGR의 오차 요인 및 1차 캘리브레이션 한계 (Fig. 4.5.1(a))
BGR 출력 특성은 기울기 오차인 PTAT 오차와 오프셋 및 곡률 오차를 포함하는 non-PTAT 오차로 나뉜다 (p.1). 고차 보상이 없는 BGR에서 non-PTAT 오차는 주로 에러 증폭기 오프셋과 전류 미러 미스매치에서 발생하며, chopping이나 auto-zeroing 및 저항 기반 전류 미러로 억제할 수 있다 (p.1). PTAT 오차만 남을 경우 칩 간 온도 드리프트 오차와 전압 오차 사이에 선형 상관관계가 형성되어 특정 온도에서 전압 오차를 보정하면 온도 드리프트도 줄일 수 있으나, 곡률 보상이 없으면 온도 드리프트가 대개 10 ppm/°C를 초과한다 (p.1).
**더 알아보기:**
- G. Maderbacher et al., "A Digitally Assisted Single-Point-Calibration CMOS Bandgap Voltage Reference with a 3σ Inaccuracy of ±0.08% for Fuel-Gauge Applications," ISSCC, pp. 1-3, 2015. (논문 [6]) — PTAT 오차만을 남겨 1점 캘리브레이션으로 높은 정확도를 달성하는 원리를 확인할 수 있다.

### 2.2 기존 온도 보상 기법의 단점 (Fig. 4.5.1(b), (c))
기존 온도 보상 기법은 piecewise compensation과 curvature compensation으로 나뉜다 (p.1). Piecewise 방식은 각 보상 구간마다 공정 변동과 소자 미스매치에 의한 오차 성분이 생겨 구간별 트리밍 비용이 크게 증가한다 (p.1). Curvature compensation 방식은 MOSFET 등의 비선형성을 이용할 때 0 K에서 0이 아닌 문턱전압이 도입되어 오프셋이 발생하고, 캐리어 이동도의 온도 특성이 공정 노드에 종속된다 (p.1).
**더 알아보기:**
- K. Chen et al., "A 1.16-V 5.8-to-13.5-ppm/°C Curvature-Compensated CMOS Bandgap Reference Circuit with a Shared Offset-Cancellation Method for Internal Amplifiers," IEEE JSSC, vol. 56, no. 1, pp. 267-276, Jan. 2021. (논문 [5]) — 증폭기 오프셋 상쇄를 적용한 구간별/곡률 보상 BGR 회로 구조를 다룬다.

## 3. 논문의 핵심 개념 — 논문 흐름 순서대로

### 3.1 V_CTAT 테일러 전개와 비선형 PTAT 전압 모델링 (Fig. 4.5.1(d))
V_CTAT의 비선형 성분을 온도에 대해 테일러 전개하여 V_CTAT = V_Eg0 - A*T^2 - B*T의 2차 함수 형태로 근사한다 (p.1). 여기서 V_Eg0는 0 K에서의 반도체 밴드갭 전압이고 A와 B는 공정 파라미터 계수다 (p.1). 선형 V_PTAT에 선형 증폭 계수 alpha(T)를 곱해 alpha(T)*V_PTAT = A*T^2 + B*T 형태의 비선형 PTAT 전압을 구성하면 V_CTAT의 2차 곡률 성분을 보상하여 출력을 V_BG = V_Eg0로 유지할 수 있다 (p.1).

### 3.2 듀티 사이클 제어 저항(DCR) 기반 alpha(T) 구현 (Fig. 4.5.2(a), (c))
확산 저항 대신 폴리실리콘 저항 매칭에 적합하도록 듀티 사이클 D로 스위칭되는 DCR(R_X)을 사용한다 (p.1). 저항 R_X의 등가 저항은 R_1 / (2 - D)로 표현된다 (p.1). 이로써 증폭 계수 alpha가 온도에 대해 선형적인 관계를 갖게 된다 (p.1). Fig. 4.5.2(c)의 식에서 R_S는 V_PTAT의 1차 항을 조절하는 노브가 되고, R_R은 V_PTAT의 2차 항을 조절하는 노브가 된다 (p.1).

### 3.3 DCR 클록 생성기 회로 (Fig. 4.5.2(b), (c))
CLK_DCR 클록 생성기는 V_BG를 이용하여 램프 전압 V_RAMP를 생성한 뒤, 이를 k 배의 V_PTAT 전압인 V_PTAT,CMP와 비교한다 (p.1). 비교기 출력이 듀티 사이클 신호 CLK_DCR이 된다 (p.1). 이를 통해 듀티 사이클 D(T)가 온도에 비례하도록 형성된다 (p.1, p.2).

### 3.4 BGR 코어 및 비선형 오차 억제 구조 (Fig. 4.5.3(a))
전류 미러와 증폭기로 인한 non-PTAT 오차를 억제하기 위해 저항 기반 전류 미러와 chopping 증폭기를 적용한다 (p.1). 모든 바이어스 전류와 전압은 PSR 특성을 높이기 위해 음궤환 루프를 갖는 beta multiplier 회로로 생성된다 (p.1). 공정 변동에 의한 비정확성을 보정하기 위해 V_BG의 선형 항과 비선형 항을 각각 캘리브레이션하는 2개의 저항 DAC(RDAC)를 내장한다 (p.1).

### 3.5 2차원 트리밍 코드 상관관계 및 단일 파라미터 트리밍 (Fig. 4.5.3(b), Fig. 4.5.5(b))
선형 항 트리밍 코드(code1, R_S)와 2차 항 트리밍 코드(code2, R_R)의 관계를 시뮬레이션으로 분석하면 상호 유도가 가능하다 (p.1). 각 칩 샘플의 최적 트리밍 코드 간 선형 피팅 관계를 기반으로 하나의 파라미터만으로 트리밍을 수행할 수 있다 (p.1).

## 4. 측정 결과
- **제작·측정 조건:** 0.18 μm CMOS 공정으로 제작되었으며, 칩 면적은 0.068 mm2이다 (p.1). 공급 전압 1.8 V에서 소비 전류는 15 μA이다 (p.1). 측정 온도 범위는 -40 °C ~ 125 °C이고, 공급 전압 동작 범위는 1.5 V ~ 3.3 V이다 (p.1). 총 10개 테스트 칩에 대해 평가가 수행되었다 (p.1, p.3).
- **핵심 성능 표:**

| 항목 | 값 (전후 비교는 A → B) | 근거 (Fig./쪽) |
| :--- | :--- | :--- |
| 최적 온도 계수 (TC) | 13.19 ppm/°C (보상 전) → 0.51 ppm/°C (보상 후) | Fig. 4.5.4(a) (p.3) |
| 1점 트리밍 시 평균 TC | 1.86 ppm/°C | Fig. 4.5.5(d) (p.1, p.3) |
| 1점 트리밍 시 출력 오차 (3σ/μ) | ±0.042% | Fig. 4.5.5(d) (p.1, p.3) |
| 2점 트리밍 시 평균 TC | 1.02 ppm/°C | Fig. 4.5.5(c) (p.1, p.3) |
| 2점 트리밍 시 출력 오차 (3σ/μ) | ±0.066% | Fig. 4.5.5(c) (p.1, p.3) |
| 적분 잡음 (0.1 Hz ~ 1 kHz) | 44 μVrms | Fig. 4.5.4(b) (p.1, p.3) |
| PSR (10 Hz) | 약 −85 dB | Fig. 4.5.4(c) (p.1, p.3) |
| PSR (1 kHz) | 약 −63 dB | Fig. 4.5.4(c) (p.1, p.3) |
| 라인 레귤레이션 (1.5 V ~ 3.3 V) | 41.95 ppm/V (0.0042 %/V) | Fig. 4.5.4(d), Fig. 4.5.6 (p.1, p.3) |

- **반례 측정과 해석:** 곡률 보상이 없는 모드와 있는 모드를 -40 °C ~ 125 °C 범위에서 비교 측정한 결과, 보상이 없을 때 최적 TC는 13.19 ppm/°C였고 곡률 보상 적용 후 0.51 ppm/°C로 측정되어 온도 안정성이 25배 향상되었다 (p.1, p.3).
- **측정 조건 특이사항:** 두 가지 트리밍 모드가 지원된다: 상온(20 °C)에서의 단일 온도점 트리밍과, 0 °C 및 80 °C에서의 2개 온도점 트리밍이다 (p.1).
- **비교표:**

| Parameter | This work | JSSC '25 [1] | JSSC '24 [2] | TCAS-I '22 [3] | JSSC '21 [4] | JSSC '21 [5] | ISSCC '15 [6] |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Technology (nm) | 180 | 4 | 65 | 180 | 180 | 130 | 130 |
| Supply Voltage (V) | 1.5 ~ 3.3 | > 0.9 | 1.2 ~ 2.5 | 3.2 ~ 3.7 | 1.8±10% | 1.3 ~ 3.3 | 1.5±10% |
| Total Current (μA) | 15 | 49.5 | 0.81 | 409 | 17 | 120 | 10.5 |
| Compensation | curvature | / | / | curvature | curvature | piecewise | / |
| Temp. Range (°C) | -40 ~ 125 | -10 ~ 110 | -40 ~ 125 | -25 ~ 125 | -40 ~ 125 | -40 ~ 150 | -40 ~ 120 |
| TC (ppm/°C) | 0.51 (best)<br>0.61 - 1.28 (2pt)<br>0.61 - 2.8 (1pt) | 9 - 45 | 18.6 - 28.8 | 0.611ᴬ<br>0.7 - 1.557ᴮ | 3.2 - 5.5 | 2.3 ~ 6.3ᴬ<br>5.78 - 13.5ᴮ | 7 |
| Output Voltage (V) | 1.221 | 0.45 | 1.001 | 2.14 | 1.1419 | 1.16 | 1.215 |
| 3σ Inaccuracy (%) | ±0.066 (2pt)<br>±0.042 (1pt) | ±1.1 | ±0.04ᴬ<br>±0.36ᴮ | / | +0.02, -0.12 | 1.62 | +0.08 |
| Line Regulation (%/V) | 0.0042 | / | 0.13 | 0.0146 | / | 0.03 | / |
| PSR (dB) | -85@10Hz | -40@DC | -58@10Hz | -63.4@10Hz<br>-56.5@1kHz | -76@DC | -82@10Hz | / |
| Noise @BW | 44 μV<br>@0.1-1kHz | / | 457 μV<br>@0.1-10 Hz | 15 μV<br>@1-1kHz | 56 μV<br>@1-1kHz | 175.5 μV<br>@0.1-10 Hz | / |
| Trim parameters & points | 1-parameter<br>2-pt trim | 2-parameter<br>2-pt trim | 1-parameter<br>2-pt trim | 3-parameter<br>2-pt trim | 1-parameter<br>1-pt trim | / | 1-parameter<br>1-pt trim |
| Area (mm2) | 0.068 | 0.006 | 0.04 | 0.256 | 0.38 | 0.08 | 0.034 |

ᴬ simulation result, ᴮ measurement result. (p.3)

## 5. Figure·수식 색인 (슬라이드 목록)

| Figure | 캡션 제목 (원문) | 쪽 | md 항목 | 발표 섹션 | 함께 쓸 식 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| — | (Problem Statement) | p.1 | 1, 2.1, 2.2 | Motivation | — |
| Figure 4.5.1 | Errors in BGR (a), drawbacks of previous compensation methods (b, c), and the proposed BGR (d). | p.2 | 2.1, 2.2, 3.1 | Motivation / Key Concept | Fig. 4.5.1(c),(d) 수식 |
| Figure 4.5.2 | Schematics of the proposed BGR core (a), CLKDCR generator (b), VRAMP generator and comparator (c). | p.2 | 3.2, 3.3 | Key Concept / Implementation | Fig. 4.5.2(a),(c) 수식 |
| Figure 4.5.3 | Schematics of the proposed BGR (a), RDAC and the simulated relationship between trimming codes (b). | p.3 | 3.4, 3.5 | Implementation | Fig. 4.5.3(b) 수식 |
| Figure 4.5.4 | Measured temperature drift comparison (a), noise (b), PSR (c), and LR (d) of the proposed BGR. | p.3 | 4 | Results | — |
| Figure 4.5.5 | Measured VBG of 10 chips (a), relationship of trimming codes (b), and histograms of VBG (c, d). | p.3 | 3.5, 4 | Results | — |
| Figure 4.5.6 | Performance summary and comparison with state-of-the-art bandgap references. | p.3 | 4 | Results | — |
| Figure 4.5.7 | Die micrograph (a), current consumption breakdown (b), and performance comparison (c). | p.3 | 4 | Results | — |

**수식 목록:**
- 논문 본문에는 번호가 부여된 독립된 수식이 없으며, 모든 주요 수식은 본문 텍스트 내 인라인 형태(p.1) 또는 그림 내부(Fig. 4.5.1, Fig. 4.5.2, Fig. 4.5.3)에 번호 없이 표기되어 있다 (p.1, p.2, p.3).

## 6. 참고문헌 (논문 reference list 원문)
[1] Y. Li et al., “Compact PNP BJT-Based Temperature Sensor and Sub-1-V Bandgap Reference for SoC Applications in 4-nm FinFET,” IEEE JSSC, vol. 60, no. 8, pp. 2842-2853, Aug. 2025. http://doi.org/10.1109/JSSC.2024.3524245
[2] C.-W. U et al., “Sub-μW Auto-Calibration Bandgap Voltage Reference with 1σ Inaccuracy of ± 0.12% Within − 40°C to 120°C,” IEEE JSSC, vol. 59, no. 2, pp. 540-550, Feb. 2024. http://doi.org/10.1109/JSSC.2023.3294996
[3] S. Huang et al., “A Sub-1 ppm/°C Bandgap Voltage Reference with High-Order Temperature Compensation in 0.18-μm CMOS Process,” IEEE TCAS-I, vol. 69, no. 4, pp. 1408-1416, April 2022. http://doi.org/10.1109/TCSI.2021.3139908
[4] J. -H. Boo et al., “A Single-Trim Switched Capacitor CMOS Bandgap Reference with a 3σ Inaccuracy of +0.02%, −0.12% for Battery-Monitoring Applications,” IEEE JSSC, vol. 56, no. 4, pp. 1197-1206, April 2021. http://doi.org/10.1109/JSSC.2020.3044165
[5] K. Chen et al., “A 1.16-V 5.8-to-13.5-ppm/°C Curvature-Compensated CMOS Bandgap Reference Circuit with a Shared Offset-Cancellation Method for Internal Amplifiers,” IEEE JSSC, vol. 56, no. 1, pp. 267-276, Jan. 2021. http://doi.org/10.1109/JSSC.2020.3033467
[6] G. Maderbacher et al., “A Digitally Assisted Single-Point-Calibration CMOS Bandgap Voltage Reference with a 3σ Inaccuracy of ±0.08% for Fuel-Gauge Applications,” ISSCC, pp. 1-3, 2015. http://doi.org/10.1109/ISSCC.2015.7062946
[7] K. Leung et al., “A 2-V 23-μA 5.3-ppm/°C curvature-compensated CMOS bandgap voltage reference,” IEEE JSSC, vol. 38, no. 3, pp. 561-564, March 2003. http://doi.org/10.1109/JSSC.2002.808328