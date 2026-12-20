# A 1ppm/°C and ±0.066% 3σ Accuracy Bandgap Reference with Temperature-Adaptive PTAT Scaling – 학습 경로
> 생성: Paper → Seminar 웹 v0.10 · 모델 gemini-3.8-flash · 2026-12-20 (AI 초안 · 숫자+단위 39개 원문 대조, 자동 수정 3개 · 표·그림 안의 값 10개와 그림 번호는 원문 확인)
**저자:** Jiaqing Rui, Liangjian Lyu, Yuting Wan, Kexin Shan, Wenxian Gu, C.-J. Richard Shi, Xing Wu / **출판처:** IEEE International Solid-State Circuits Conference (ISSCC), Session 4, pp. 84-86 / **연도:** 2026 / **DOI:** 10.1109/ISSCC49663.2026.11409143
> 쪽 표기 (p.N)는 PDF 쪽 번호다.

## 1. 논문 한눈에
- **문제:** 기존 BGR의 온도 보상 방식 중 piecewise 보상은 구간별 공정 변동과 부정합으로 인해 segment-by-segment trimming 비용이 증가하고, MOSFET 비선형성을 이용하는 curvature 보상은 0 °K에서 non-zero 문턱전압으로 인한 오프셋을 유발하며 이동도의 온도 특성이 공정 노드에 종속되는 한계가 있다 (p.1).
- **핵심 아이디어:** BGR 코어 자체의 V_PTAT(V_T · ln(N))를 활용하여 duty-cycled resistor (DCR) 기반으로 온도 의존적 증폭 계수 α(T)를 형성함으로써, 0 °K 오프셋 유입 없이 V_CTAT의 비선형 곡률을 보상하는 비선형 PTAT 전압을 생성한다 (p.1).
- **결과:** 0.18 μm CMOS에서 1.8 V 전원 하에 15 μA 소비전류 및 0.068 mm² 면적으로 구현되었으며, −40 ~ 125 °C 범위에서 최적 0.51 ppm/°C 온도 계수, single-point trimming 시 1.86 ppm/°C 및 ±0.042% (3σ/μ), two-point trimming 시 1.02 ppm/°C 및 ±0.066% (3σ/μ)의 평균 정확도를 달성하였다 (p.1, p.3).

**핵심 기여**
1. 0 °K에서 0 μV인 V_PTAT의 고유 특성을 이용하여 오프셋 오차를 원천 배제한 비선형 PTAT 스케일링 곡률 보상 기법 제안 (p.1)
2. DCR의 스위칭 듀티비 D를 VPTAT 기반 ramp 비교기로 제어하여 선형 α(T) 및 2차 보상 전압을 독립 조절 가능하도록 구현 (p.1, p.2)
3. 두 개의 RDAC(Code1, Code2) 사이의 상관관계를 이용해 단일 파라미터로 linear 항과 nonlinear 항을 보정하는 1-point 및 2-point 트리밍 방식 확립 (p.1, p.3)

## 2. 배경지식 — 이 논문을 읽기 전에
### 2.1 BGR의 오차 분류 및 상관관계 (Fig. 4.5.1(a))
고차 보상이 없는 BGR 출력 특성은 기울기 오차인 PTAT 오차와, 오프셋 및 곡률 오차를 포함하는 non-PTAT 오차로 나뉜다 (p.1). non-PTAT 오차는 주로 에러 증폭기의 오프셋 전압과 전류 미러의 부정합에서 발생한다 (p.1). chopping이나 auto-zeroing 기법을 적용하고 MOSFET 전류 미러를 저항 기반 전류 미러로 대체하면 non-PTAT 오차를 억제할 수 있다 (p.1). 회로에 PTAT 오차만 남으면 칩 간 온도 드리프트 오차와 전압 오차 사이에 선형 상관관계가 형성되어 특정 온도에서 전압 오차를 보정하면 온도 드리프트 오차도 함께 감소한다 (p.1).
**더 알아보기:**
- G. Maderbacher et al., “A Digitally Assisted Single-Point-Calibration CMOS Bandgap Voltage Reference with a 3σ Inaccuracy of ±0.08% for Fuel-Gauge Applications,” ISSCC, pp. 1-3, 2015. (논문 [6]) — 단일 온도 보정을 통한 BGR 정확도 개선 원리를 확인할 수 있다.

### 2.2 Piecewise 및 전통적 Curvature 보상의 한계 (Fig. 4.5.1(b), (c))
Piecewise 온도 보상 구조는 각 보상 구간마다 공정 변동과 소자 부정합으로 인해 오차 성분이 발생하며, 이를 없애기 위해서는 세그먼트별 trimming이 필요하여 비용이 크게 상승한다 (p.1). MOSFET 비선형성을 이용한 전통적 curvature 보상은 0 °K에서 0이 아닌 문턱전압으로 인해 회로에 추가적인 오프셋이 발생한다 (p.1). 또한 캐리어 이동도의 온도 곡률 특성이 특정 공정 노드에 국한되어 첨단 공정 적용에 제약이 따른다 (p.1).
**더 알아보기:**
- K. Chen et al., “A 1.16-V 5.8-to-13.5-ppm/°C Curvature-Compensated CMOS Bandgap Reference Circuit with a Shared Offset-Cancellation Method for Internal Amplifiers,” IEEE JSSC, vol. 56, no. 1, pp. 267-276, Jan. 2021. (논문 [5]) — piecewise 및 증폭기 오프셋 억제 BGR 구조의 특성을 확인할 수 있다.

### 2.3 저항 온도계수를 이용한 곡률 보상의 문제점 (Fig. 4.5.1(d))
전통적 BGR 출력은 V_BG = V_CTAT + α · V_PTAT 로 합성되며, V_CTAT의 온도에 대한 테일러 전개는 V_CTAT = V_Eg0 − A · T² − B · T 로 근사화할 수 있다 (p.1). 비선형 항을 상쇄하기 위해 서로 다른 온도 계수를 갖는 확산 저항(diffused resistor)을 조합하는 방식이 제안된 바 있다 (p.1). 그러나 확산 저항은 정밀도가 낮고 부정합이 크며, 널리 사용되는 폴리실리콘 저항과의 정합이 어렵다 (p.1).
**더 알아보기:**
- K. Leung et al., “A 2-V 23-μA 5.3-ppm/°C curvature-compensated CMOS bandgap voltage reference,” IEEE JSSC, vol. 38, no. 3, pp. 561-564, March 2003. (논문 [7]) — 서로 다른 온도계수 저항을 이용한 BGR 곡률 보상 원리를 다룬다.

## 3. 논문의 핵심 개념 — 논문 흐름 순서대로
### 3.1 V_PTAT 기반 무오프셋 비선형 전압 생성 원리 (Fig. 4.5.1(d))
BGR 코어 내부의 V_PTAT(V_T · ln(N))는 0 °K에서 0 μV가 되므로 오프셋 오차를 유발하지 않는다 (p.1). 본 논문은 온도에 따라 선형적으로 변하는 증폭 계수 α(T)를 도입하여 α(T) · V_PTAT = A · T² + B · T 형태의 비선형 PTAT 전압을 합성한다 (p.1). 각 차수 계수를 유연하게 조절함으로써 V_CTAT의 곡률을 보상하고 최종 출력을 V_BG = V_Eg0로 안정화한다 (p.1).

### 3.2 Duty-Cycled Resistor (DCR) 제어 원리 (Fig. 4.5.2(a))
확산 저항 대신 duty-cycled resistor (DCR) Rx를 사용하여 곡률 보상에 필요한 온도 계수를 생성한다 (p.1). Rx는 듀티비 D를 갖는 클럭 CLK_DCR로 제어되며, 스위칭 듀티비 D를 조절함에 따라 등가 저항이 R_1 / (2 − D)로 설정되어 증폭 계수 α가 온도에 대해 선형적인 관계를 갖도록 만든다 (p.1). DCR 등가 저항 식과 증폭 계수 α(T) 식은 Fig. 4.5.2(a)의 식에 나타나 있다 (p.2).

### 3.3 CLK_DCR 생성기 및 독립 튜닝 노브 (Fig. 4.5.2(b), (c))
CLK_DCR 발생 회로는 V_BG를 이용하여 램프 신호 V_RAMP를 생성한 뒤, 이를 k배 된 V_PTAT (V_PTAT,CMP)와 비교하여 듀티비 신호 CLK_DCR를 출력한다 (p.1, p.2). 이 구조에서 유도된 비선형 PTAT 전압 α(T) · V_PTAT의 수식(Fig. 4.5.2(c)의 식)에 따르면, R_S는 V_PTAT의 1차 항을 조절하는 노브가 되고 R_R은 V_PTAT의 2차 항을 조절하는 노브 역할을 수행한다 (p.1, p.2).

### 3.4 BGR 코어 회로 및 저항 DAC (RDAC) 캘리브레이션 (Fig. 4.5.3(a), (b))
전류 미러와 증폭기로 인한 non-PTAT 오차를 최소화하기 위해 저항 기반 전류 미러와 chopping 증폭기를 적용한다 (p.1). 모든 바이어스 전류와 전압은 PSR을 개선하기 위해 음궤환 루프를 포함하는 β multiplier 회로로 생성한다 (p.1). 공정 변동에 대응하여 선형 항과 비선형 항을 각각 캘리브레이션하기 위해 두 개의 N-bit RDAC(R_S 및 R_R)를 집적한다 (p.1, p.3). 시뮬레이션 결과 Code1과 Code2 간의 상관관계가 검증되어 하나의 코드로 다른 코드를 도출할 수 있음을 확인하였다 (p.1, p.3).

### 3.5 1-Point 및 2-Point 트리밍 기법 (Fig. 4.5.5(a)-(d))
설계된 칩은 상온(20 °C)에서의 single-temperature-point 트리밍과 0 °C 및 80 °C에서의 two-temperature-point 트리밍 모드를 지원한다 (p.1). 10개 테스트 칩의 최적 트리밍 코드를 선형 피팅하여 단일 파라미터 기반 트리밍을 수행한다 (p.1, p.3). two-point 트리밍 결과 칩들의 평균 온도 드리프트는 1.02 ppm/°C, 평균 출력 전압 오차(3σ/μ)는 ±0.066%를 나타내었으며, 20 °C 단일 포인트 트리밍 결과 평균 온도 드리프트는 1.86 ppm/°C, 평균 출력 전압 오차(3σ/μ)는 ±0.042%를 나타내었다 (p.1, p.3).

## 4. 측정 결과
- **제작·측정 조건:** 0.18 μm CMOS 공정, 코어 면적 0.068 mm², 전원 전압 1.5 ~ 3.3 V (측정 공칭 1.8 V), 소비전류 15 μA (@ 1.8 V_DD), 측정 온도 범위 −40 ~ 125 °C, 테스트 칩 10개 (p.1, p.3).
- **핵심 성능 표:**
| 항목 | 값 (전후 비교는 A → B) | 근거 (Fig./쪽) |
| :--- | :--- | :--- |
| 최적 온도 계수 (TC) | 13.19 ppm/°C (w/o DCR) → 0.51 ppm/°C (w/ DCR) | Fig. 4.5.4(a) (p.1, p.3) |
| Two-point 트리밍 평균 TC (0 °C, 80 °C) | 1.02 ppm/°C (0.61 ~ 1.28 ppm/°C) | Fig. 4.5.5(c), Fig. 4.5.6 (p.1, p.3) |
| Two-point 트리밍 전압 오차 (3σ/μ) | ±0.066% | Fig. 4.5.5(c), Fig. 4.5.6 (p.1, p.3) |
| Single-point 트리밍 평균 TC (20 °C) | 1.86 ppm/°C (0.61 ~ 2.8 ppm/°C) | Fig. 4.5.5(d), Fig. 4.5.6 (p.1, p.3) |
| Single-point 트리밍 전압 오차 (3σ/μ) | ±0.042% | Fig. 4.5.5(d), Fig. 4.5.6 (p.1, p.3) |
| Line Regulation (1.5 ~ 3.3 V) | 41.95 ppm/V (0.0042 %/V) | Fig. 4.5.4(d), Fig. 4.5.6 (p.1, p.3) |
| PSR (@ 10 Hz) | −85 dB | Fig. 4.5.4(c), Fig. 4.5.6 (p.1, p.3) |
| PSR (@ 1 kHz) | −63 dB | Fig. 4.5.4(c) (p.1, p.3) |
| 적분 잡음 (0.1 Hz ~ 1 kHz) | 44 μV_rms | Fig. 4.5.4(b), Fig. 4.5.6 (p.1, p.3) |
| 출력 기준 전압 (V_BG) | 1.221 V | Fig. 4.5.6 (p.3) |
| 전류 소모 세부 내역 | BGR Core: 8 μA, Compa.: 4 μA, V_RAMP Gen.: 2 μA, Bias Gen.: 1 μA | Fig. 4.5.7(b) (p.3) |

- **반례 측정과 해석:** DCR 보상 기능을 적용하지 않았을 때 V_BG의 최적 TC는 13.19 ppm/°C였으나, 제안된 곡률 보상 방식을 적용했을 때 0.51 ppm/°C로 측정되어 온도 안정성이 25-fold 개선되었다 (p.1, p.3).
- **측정 조건 특이사항:** Line Regulation은 1.5 V에서 3.3 V 전원 전압 범위에서 측정되었으며 41.95 ppm/V를 기록하였다 (p.1, p.3).
- **비교표:**
(Fig. 4.5.6 원문 그대로 인용)

| Parameter | This work | JSSC '25 [1] | JSSC '24 [2] | TCAS-I '22 [3] | JSSC '21 [4] | JSSC '21 [5] | ISSCC '15 [6] |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| Technology (nm) | 180 | 4 | 65 | 180 | 180 | 130 | 130 |
| Supply Voltage (V) | 1.5 ~ 3.3 | > 0.9 | 1.2 ~ 2.5 | 3.2 ~ 3.7 | 1.8±10% | 1.3 ~ 3.3 | 1.5±10% |
| Total Current (μA) | 15 | 49.5 | 0.81 | 409 | 17 | 120 | 10.5 |
| Compensation | curvature | / | / | curvature | curvature | piecewise | / |
| Temp. Range (°C) | −40 ~ 125 | −10 ~ 110 | −40 ~ 125 | −25 ~ 125 | −40 ~ 125 | −40 ~ 150 | −40 ~ 120 |
| TC (ppm/°C) | 0.51 (best)<br>0.61 ~ 1.28 (2pt)<br>0.61 ~ 2.8 (1pt) | 9 ~ 45 | 18.6 ~ 28.8 | 0.611ᴬ<br>0.7 ~ 1.557ᴮ | 3.2 ~ 5.5 | 2.3 ~ 6.3ᴬ<br>5.78 ~ 13.5ᴮ | 7 |
| Output Voltage (V) | 1.221 | 0.45 | 1.001 | 2.14 | 1.1419 | 1.16 | 1.215 |
| 3σ Inaccuracy (%) | ±0.066 (2pt)<br>±0.042 (1pt) | ±1.1 | ±0.04ᴬ<br>±0.36ᴮ | / | +0.02, −0.12 | 1.62 | +0.08 |
| Line Regulation (%/V) | 0.0042 | / | 0.13 | 0.0146 | / | 0.03 | / |
| PSR (dB) | −85@10Hz | −40@DC | −58@10Hz | −63.4@10Hz<br>−56.5@1kHz | −76@DC | −82@10Hz | / |
| Noise @BW | 44 μV<br>@0.1–1kHz | / | 457 μV<br>@0.1–10 Hz | 15 μV<br>@1–1kHz | 56 μV<br>@1–1kHz | 175.5 μV<br>@0.1–10 Hz | / |
| Trim parameters & points | 1-parameter<br>2-pt trim | 2-parameter<br>2-pt trim | 1-parameter<br>2-pt trim | 3-parameter<br>2-pt trim | 1-parameter<br>1-pt trim | / | 1-parameter<br>1-pt trim |
| Area (mm²) | 0.068 | 0.006 | 0.04 | 0.256 | 0.38 | 0.08 | 0.034 |

ᴬ simulation result, ᴮ measurement result.

## 5. Figure·수식 색인 (슬라이드 목록)
| Figure | 캡션 제목 (원문) | 쪽 | md 항목 | 발표 섹션 | 함께 쓸 식 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| — | (Problem Statement) | p.1 | 1, 2.1, 2.2 | Motivation | V_CTAT = V_Eg0 − A·T² − B·T |
| Figure 4.5.1 | Errors in BGR (a), drawbacks of previous compensation methods (b, c), and the proposed BGR (d). | p.2 | 2.1, 2.2, 2.3, 3.1 | Motivation | Fig. 4.5.1(c), (d)의 식 |
| Figure 4.5.2 | Schematics of the proposed BGR core (a), CLK_DCR generator (b), V_RAMP generator and comparator (c). | p.2 | 3.2, 3.3 | Key Concept | Fig. 4.5.2(a), (c)의 식 |
| Figure 4.5.3 | Schematics of the proposed BGR (a), RDAC and the simulated relationship between trimming codes (b). | p.3 | 3.4 | Implementation | Fig. 4.5.3(b)의 식 |
| Figure 4.5.4 | Measured temperature drift comparison (a), noise (b), PSR (c), and LR (d) of the proposed BGR. | p.3 | 4 | Results | — |
| Figure 4.5.5 | Measured V_BG of 10 chips (a), relationship of trimming codes (b), and histograms of V_BG (c, d). | p.3 | 3.5, 4 | Results | — |
| Figure 4.5.6 | Performance summary and comparison with state-of-the-art bandgap references. | p.3 | 4 | Results | — |
| Figure 4.5.7 | Die micrograph (a), current consumption breakdown (b), and performance comparison (c). | p.3 | 4 | Results | — |

**수식 목록:**
| 식 | 쪽 | 무엇을 나타내는지 한 줄 |
| :--- | :--- | :--- |
| V_BG = V_CTAT + α · V_PTAT | p.1 | 전통적 BGR의 CTAT 및 PTAT 합성 출력 전압 기본 관계식 |
| V_CTAT = V_Eg0 − A·T² − B·T | p.1 | 온도에 대한 V_CTAT의 2차 테일러 근사 전개식 |
| α(T) · V_PTAT = A·T² + B·T | p.1 | V_CTAT 곡률을 완벽히 상쇄하기 위한 비선형 PTAT 전압 수식 |
| Fig. 4.5.2(a)의 식 | p.2 | DCR 등가 저항 R_x,eq = R_1 / (2 − D) 및 이로 인한 증폭 계수 α(T)의 관계식 |
| Fig. 4.5.2(c)의 식 | p.2 | V_RAMP 생성 시간 및 듀티비 D(T), 그리고 R_S 및 R_R로 분리 표현된 α(T)·V_PTAT의 1차 및 2차 항 유도식 |
| Fig. 4.5.3(b)의 식 | p.3 | RDAC trimming code1(R_S) 변화량과 code2(R_R) 변화량 간의 상관관계식 |

## 6. 참고문헌 (논문 reference list 원문)
[1] Y. Li et al., “Compact PNP BJT-Based Temperature Sensor and Sub-1-V Bandgap Reference for SoC Applications in 4-nm FinFET,” IEEE JSSC, vol. 60, no. 8, pp. 2842-2853, Aug. 2025. http://doi.org/10.1109/JSSC.2024.3524245
[2] C.-W. U et al., “Sub-μW Auto-Calibration Bandgap Voltage Reference with 1σ Inaccuracy of ± 0.12% Within − 40°C to 120°C,” IEEE JSSC, vol. 59, no. 2, pp. 540-550, Feb. 2024. http://doi.org/10.1109/JSSC.2023.3294996
[3] S. Huang et al., “A Sub-1 ppm/°C Bandgap Voltage Reference with High-Order Temperature Compensation in 0.18-μm CMOS Process,” IEEE TCAS-I, vol. 69, no. 4, pp. 1408-1416, April 2022. http://doi.org/10.1109/TCSI.2021.3139908
[4] J. -H. Boo et al., “A Single-Trim Switched Capacitor CMOS Bandgap Reference with a 3σ Inaccuracy of +0.02%, −0.12% for Battery-Monitoring Applications,” IEEE JSSC, vol. 56, no. 4, pp. 1197-1206, April 2021. http://doi.org/10.1109/JSSC.2020.3044165
[5] K. Chen et al., “A 1.16-V 5.8-to-13.5-ppm/°C Curvature-Compensated CMOS Bandgap Reference Circuit with a Shared Offset-Cancellation Method for Internal Amplifiers,” IEEE JSSC, vol. 56, no. 1, pp. 267-276, Jan. 2021. http://doi.org/10.1109/JSSC.2020.3033467
[6] G. Maderbacher et al., “A Digitally Assisted Single-Point-Calibration CMOS Bandgap Voltage Reference with a 3σ Inaccuracy of ±0.08% for Fuel-Gauge Applications,” ISSCC, pp. 1-3, 2015. http://doi.org/10.1109/ISSCC.2015.7062946
[7] K. Leung et al., “A 2-V 23-μA 5.3-ppm/°C curvature-compensated CMOS bandgap voltage reference,” IEEE JSSC, vol. 38, no. 3, pp. 561-564, March 2003. http://doi.org/10.1109/JSSC.2002.808328