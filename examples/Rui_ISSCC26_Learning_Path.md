# A 1ppm/°C and ±0.066% 3σ Accuracy Bandgap Reference with Temperature-Adaptive PTAT Scaling – 학습 경로
> 생성: Paper → Seminar 웹 v0.10 · 모델 gemini-3.8-flash · 2026-12-20 (AI 초안 · 숫자+단위 42개 원문 대조, 자동 수정 3개 · 표·그림 안의 값 10개와 그림 번호는 원문 확인)
**저자:** Jiaqing Rui, Liangjian Lyu, Yuting Wan, Kexin Shan, Wenxian Gu, C.-J. Richard Shi, Xing Wu / **출판처:** IEEE International Solid-State Circuits Conference (ISSCC), Session 4, pp. 84-86 / **연도:** 2026 / **DOI:** 10.1109/ISSCC49663.2026.11409143
> 쪽 표기 (p.N)는 PDF 쪽 번호다.

## 1. 논문 한눈에
- **문제:** 기존 piecewise 보상 기법은 공정 변동과 소자 부정합으로 인해 각 구간마다 오차 성분이 생겨 구간별 트리밍 비용이 증가하며, 곡률 보상(curvature compensation) 기법은 보상 회로 자체로 인해 추가적인 offset을 유발하거나 공정 의존적인 이동도 특성 때문에 타 공정 적용 시 설계 의도대로 보상되지 않는 한계를 갖는다 (p.1).
- **핵심 아이디어:** BGR 코어에 내재된 PTAT 전압에 듀티 사이클 저항(duty-cycled resistor, DCR)으로 생성한 온도 선형 증폭 계수 α(T)를 곱해 2차 PTAT 전압을 합성함으로써, 0 K에서의 offset 도입 없이 VCTAT의 비선형 곡률을 정밀하게 보상한다 (p.1).
- **결과:** 0.18 μm CMOS 공정에서 0.068 mm² 면적과 1.8 V 전원 하 15 μA 전류 소모를 보이며, 곡률 보상 적용 시 최적 온도 계수 0.51 ppm/°C, 2-point 트리밍 후 평균 온도 드리프트 1.02 ppm/°C 및 ±0.066% (3σ) 전압 정확도를 달성한다 (p.1, p.3).

**핵심 기여**
1. 0 K에서 0 μV를 갖는 V_T·ln(N) 성분을 기반으로 비선형 PTAT 전압을 만들어 추가 offset 없이 VCTAT 비선형성을 보상하는 구조 제안 (Section 4.5, p.1).
2. 램프 신호와 VPTAT 신호를 비교하여 듀티 사이클 D를 선형 제어하는 DCR 기반 온도 적응형 이득 α(T) 구현 및 1차/2차 항의 독립 조절 기법 (Section 4.5, p.1, p.2).
3. 1차 선형 보정 코드(code1)와 2차 곡률 보정 코드(code2)의 상관관계를 이용해 단일 파라미터 기반으로 1-point 및 2-point 고정밀 캘리브레이션을 가능하게 한 설계 (Section 4.5, p.1, p.3).

## 2. 배경지식 — 이 논문을 읽기 전에
### 2.1 BGR의 비선형성 및 VCTAT의 2차 테일러 전개 근사
전통적인 BGR 출력 VBG는 절대 온도에 반비례하는 VCTAT 전압과 비례하는 VPTAT 전압의 선형 결합(VBG = VCTAT + α·VPTAT)으로 구성된다 (p.1). 그러나 VCTAT는 온도에 따라 비선형 성분을 가지며, 온도에 대해 2차 테일러 전개 시 VCTAT = VEg0 - A·T² - B·T로 근사할 수 있다 (p.1). 여기서 VEg0는 0 K에서의 반도체 밴드갭 전압이고 A와 B는 공정 파라미터에 의존하는 계수다 (p.1). 고차 보상이 없으면 온도 드리프트가 통상 10 ppm/°C를 초과하여 고정밀 응용에 부적합하다 (p.1).
**더 알아보기:**
- Y. Li et al., "Compact PNP BJT-Based Temperature Sensor and Sub-1-V Bandgap Reference for SoC Applications in 4-nm FinFET," IEEE JSSC, vol. 60, no. 8, pp. 2842-2853, Aug. 2025. (논문 [1]) — BJT 기반 전압 레퍼런스에서 고차 온도 드리프트 한계를 확인할 수 있다.

### 2.2 Piecewise 보상과 Curvature 보상의 문제점 (Fig. 4.5.1(b), Fig. 4.5.1(c))
Piecewise 보상 구조에서는 공정 변동과 소자 불일치로 인해 분할된 보상 구간마다 오차 성분이 생겨 구간별 트리밍(segment-by-segment trimming)이 요구되고 칩 트리밍 비용이 상승한다 (p.1). 전통적인 curvature 보상은 보상 회로 소자의 비선형성(예: MOSFET)을 이용하는 과정에서 0 K에서 0이 아닌 문턱 전압으로 인한 추가 offset을 유발한다 (p.1). 또한 캐리어 이동도의 온도 의존적 곡률 특성은 특정 공정에 의존하므로 다른 공정 적용 시 재현성이 떨어진다 (p.1).
**더 알아보기:**
- K. Chen et al., "A 1.16-V 5.8-to-13.5-ppm/°C Curvature-Compensated CMOS Bandgap Reference Circuit with a Shared Offset-Cancellation Method for Internal Amplifiers," IEEE JSSC, vol. 56, no. 1, pp. 267-276, Jan. 2021. (논문 [5]) — piecewise 및 기존 곡률 보상의 트리밍 복잡도와 한계를 비교할 수 있다.

### 2.3 Chopping 증폭기 및 저항 기반 전류 거울에 의한 Non-PTAT 오차 억제 (Fig. 4.5.3(a))
BGR 출력 오차는 PTAT 오차(기울기 오차)와 non-PTAT 오차(offset 및 곡률 오차)로 나뉜다 (p.1). Non-PTAT 오차의 주원인인 오차 증폭기의 offset 전압과 전류 거울 mismatch는 chopping 기법을 도입하고 MOSFET 전류 거울을 저항 기반 전류 거울로 대체함으로써 억제할 수 있다 (p.1). 회로 내에 PTAT 오차만 남길 경우 칩 간 온도 드리프트 오차와 전압 오차가 선형 상관관계를 갖게 되어 특정 온도에서 전압을 교정하면 드리프트 오차를 동시에 줄일 수 있다 (p.1).
**더 알아보기:**
- G. Maderbacher et al., "A Digitally Assisted Single-Point-Calibration CMOS Bandgap Voltage Reference with a 3σ Inaccuracy of ±0.08% for Fuel-Gauge Applications," ISSCC, pp. 1-3, 2015. (논문 [6]) — PTAT 오차 단일화 및 단일점 교정의 원리를 상세히 다룬다.

## 3. 논문의 핵심 개념 — 논문 흐름 순서대로
### 3.1 무오프셋 곡률 보상 원리 (Fig. 4.5.1(d))
본 논문은 BGR 코어 내부의 V_T·ln(N) 성분인 VPTAT를 사용하여 비선형 PTAT 전압을 합성한다 (p.1). V_T·ln(N)은 0 K에서 0 μV이므로 곡률 보상 항이 추가되더라도 0 K 오프셋 오차가 생기지 않는다 (p.1). VCTAT의 2차 근사식 VCTAT = VEg0 - A·T² - B·T에 대응하여, 온도 선형 증폭 계수 α(T)를 도입해 α(T)·VPTAT = A·T² + B·T가 되도록 구성한다 (p.1). 결과적으로 VBG = VCTAT + α(T)·VPTAT = VEg0가 되어 전 온도 구간에서 일정한 기준 전압을 얻는다 (p.1).

### 3.2 듀티 사이클 저항(DCR)을 활용한 선형 α(T) 구현 (Fig. 4.5.2(a))
확산 저항 간의 온도 계수 차이를 이용하는 기존 방식은 매칭 정밀도가 낮고 폴리실리콘 저항과 매칭하기 어렵다 (p.1). 이를 해결하기 위해 듀티 사이클 D를 갖는 클록 신호 CLKDCR로 제어되는 DCR(Rx)을 제안한다 (p.1). 스위칭 듀티 사이클 D를 제어하여 Rx의 등가 저항을 R1/(2 - D)로 구성함으로써 증폭 계수 α를 온도에 대해 선형적으로 비례하게 만든다 (p.1).

### 3.3 DCR 클록 생성기 및 1차/2차 독립 튜닝 노브 (Fig. 4.5.2(b), Fig. 4.5.2(c))
CLKDCR 생성 회로는 VBG를 이용해 램프 신호 VRAMP를 생성하고, 이를 k배 증폭된 VPTAT(VPTAT,CMP)와 비교하여 비교기 출력을 통해 듀티 사이클 신호 CLKDCR를 출력한다 (p.1). 수식 유도 결과로부터 α(T)·VPTAT 표현식에서 RS는 VPTAT의 1차 항을 조절하는 노브 역할을 하고, RR은 2차 항을 조절하는 독립적인 노브 역할을 수행한다 (p.1, p.2 Fig. 4.5.2(c) 식).

### 3.4 저잡음·고PSR 코어 회로 및 바이어스 회로 (Fig. 4.5.3(a))
전류 거울과 증폭기에서 유입되는 non-PTAT 오차를 최소화하기 위해 chopping 증폭기와 저항 기반 전류 거울을 BGR 코어에 채택한다 (p.1). 바이어스 회로는 부귀환 루프가 포함된 β multiplier 회로로 구성되어 모든 바이어스 전류와 전압을 생성하며, 이를 통해 바이어스 회로의 전원 전압 제거비(PSR)를 개선한다 (p.1).

### 3.5 2-D RDAC 및 단일 파라미터 기반 트리밍 기법 (Fig. 4.5.3(b), Fig. 4.5.5(b))
공정 변동으로 인한 오차를 줄이기 위해 선형 항을 보정하는 RDAC(RS)과 2차 비선형 항을 보정하는 RDAC(RR)의 두 가지 RDAC을 내장한다 (p.1). code1(RS)의 변화량과 code2(RR)의 변화량이 서로 비례적 상관관계를 갖는 점을 시뮬레이션 및 측정으로 확인하여, 최적 트리밍 코드 선형 피팅 선을 기반으로 단일 파라미터 트리밍을 수행한다 (p.1, p.3 Fig. 4.5.3(b), Fig. 4.5.5(b)).

## 4. 측정 결과
- **제작·측정 조건:** 0.18 μm CMOS 공정 제작, 칩 면적 0.068 mm², 전원 전압 1.8 V (동작 범위 1.5 ~ 3.3 V), 총 소비전류 15 μA, 온도 범위 -40 ~ 125 °C, 테스트 칩 10개 (p.1, p.3).

- **핵심 성능 표:**

| 항목 | 값 (전후 비교는 A → B) | 근거 (Fig./쪽) |  
|---|---|---|  
| 최적 온도 계수 (TC) | 보상 전 13.19 ppm/°C → 보상 후 0.51 ppm/°C (25배 향상) | Fig. 4.5.4(a), p.1 |  
| 2-point 트리밍 평균 TC | 1.02 ppm/°C (0.61 ~ 1.28 ppm/°C) | Fig. 4.5.5(c), Fig. 4.5.6, p.1 |  
| 2-point 트리밍 전압 정확도 (3σ/μ) | ±0.066% (μ = 1.221 V, σ = 0.022%) | Fig. 4.5.5(c), Fig. 4.5.6, p.1 |  
| 1-point 트리밍 평균 TC | 1.86 ppm/°C (0.61 ~ 2.8 ppm/°C) | Fig. 4.5.5(d), Fig. 4.5.6, p.1 |  
| 1-point 트리밍 전압 정확도 (3σ/μ) | ±0.042% (μ = 1.221 V, σ = 0.014%) | Fig. 4.5.5(d), Fig. 4.5.6, p.1 |  
| 적분 잡음 (Integrated Noise) | 44 μVrms (0.1 Hz ~ 1 kHz) | Fig. 4.5.4(b), p.1 |  
| 전원 전압 제거비 (PSR) | -85 dB @ 10 Hz, -63 dB @ 1 kHz | Fig. 4.5.4(c), p.1 |  
| 전압 변동률 (Line Regulation) | 41.95 ppm/V (0.0042 %/V, 1.5 ~ 3.3 V) | Fig. 4.5.4(d), Fig. 4.5.6, p.1 |  
| 전류 소모 세부 내역 | BGR 코어 8 μA, 비교기 4 μA, VRAMP 생성기 2 μA, 바이어스 생성기 1 μA (총 15 μA) | Fig. 4.5.7(b), p.3 |  

- **반례 측정과 해석:** 곡률 보상을 적용하지 않은 상태(w/o DCR)에서는 최적 TC가 13.19 ppm/°C였으나, 제안된 DCR 곡률 보상을 적용했을 때 최적 TC가 0.51 ppm/°C로 측정되어 온도 안정성이 25배 향상됨을 확인하였다 (p.1, Fig. 4.5.4(a)).
- **측정 조건 특이사항:** 트리밍 모드는 20 °C 상온에서 1회 교정하는 single-temperature-point 트리밍 모드와 0 °C 및 80 °C에서 교정하는 two-temperature-point 트리밍 모드 두 가지를 지원하여 드리프트 정확도를 단계별로 최적화할 수 있도록 하였다 (p.1).

- **비교표 (Performance Summary and Comparison with State-of-the-Art Bandgap References):**

| Parameter | This work | JSSC '25 [1] | JSSC '24 [2] | TCAS-I '22 [3] | JSSC '21 [4] | JSSC '21 [5] | ISSCC '15 [6] |
|---|---|---|---|---|---|---|---|
| Technology (nm) | 180 | 4 | 65 | 180 | 180 | 130 | 130 |
| Supply Voltage (V) | 1.5 ~ 3.3 | > 0.9 | 1.2 ~ 2.5 | 3.2 ~ 3.7 | 1.8±10% | 1.3 ~ 3.3 | 1.5±10% |
| Total Current (μA) | 15 | 49.5 | 0.81 | 409 | 17 | 120 | 10.5 |
| Compensation | curvature | / | / | curvature | curvature | piecewise | / |
| Temp. Range (°C) | -40 ~ 125 | -10 ~ 110 | -40 ~ 125 | -25 ~ 125 | -40 ~ 125 | -40 ~ 150 | -40 ~ 120 |
| TC (ppm/°C) | 0.51 (best)<br>0.61 ~ 1.28 (2pt)<br>0.61 ~ 2.8 (1pt) | 9 ~ 45 | 18.6 ~ 28.8 | 0.611ᴬ<br>0.7 ~ 1.557ᴮ | 3.2 ~ 5.5 | 2.3 ~ 6.3ᴬ<br>5.78 ~ 13.5ᴮ | 7 |
| Output Voltage (V) | 1.221 | 0.45 | 1.001 | 2.14 | 1.1419 | 1.16 | 1.215 |
| 3σ Inaccuracy (%) | ±0.066 (2pt)<br>±0.042 (1pt) | ±1.1 | ±0.04ᴬ<br>±0.36ᴮ | / | +0.02, -0.12 | 1.62 | +0.08 |
| Line Regulation (%/V) | 0.0042 | / | 0.13 | 0.0146 | / | 0.03 | / |
| PSR (dB) | -85@10Hz | -40@DC | -58@10Hz | -63.4@10Hz<br>-56.5@1kHz | -76@DC | -82@10Hz | / |
| Noise @BW | 44 μV<br>@0.1-1kHz | / | 457 μV<br>@0.1-10 Hz | 15 μV<br>@1-1kHz | 56 μV<br>@1-1kHz | 175.5 μV<br>@0.1-10 Hz | / |
| Trim parameters & points | 1-parameter<br>2-pt trim | 2-parameter<br>2-pt trim | 1-parameter<br>2-pt trim | 3-parameter<br>2-pt trim | 1-parameter<br>1-pt trim | / | 1-parameter<br>1-pt trim |
| Area (mm²) | 0.068 | 0.006 | 0.04 | 0.256 | 0.38 | 0.08 | 0.034 |

> ᴬ simulation result, ᴮ measurement result. (p.3 Fig. 4.5.6)

## 5. Figure·수식 색인 (슬라이드 목록)
| Figure | 캡션 제목 (원문) | 쪽 | md 항목 | 발표 섹션 | 함께 쓸 식 |
|---|---|---|---|---|---|
| — | — (Problem Statement) | p.1 | 1, 2.1 | Motivation | VCTAT = VEg0 - A·T² - B·T 근사식 (p.1) |
| Fig. 4.5.1(a-d) | Errors in BGR (a), drawbacks of previous compensation methods (b, c), and the proposed BGR (d). | p.2 | 2.2, 3.1 | Motivation / Key Concept | VBG = VCTAT + α(T)·VPTAT (p.1) |
| Fig. 4.5.2(a-c) | Schematics of the proposed BGR core (a), CLKDCR generator (b), VRAMP generator and comparator (c). | p.2 | 3.2, 3.3 | Implementation | α(T)·VPTAT 수식 (Fig. 4.5.2(c) 식, p.2) |
| Fig. 4.5.3(a-b) | Schematics of the proposed BGR (a), RDAC and the simulated relationship between trimming codes (b). | p.3 | 2.3, 3.4, 3.5 | Implementation | ΔCode2 = (Rcode1/Rcode2)·(RR/VBG)·(VPTAT/RS)·ΔCode1 (Fig. 4.5.3(b) 식, p.3) |
| Fig. 4.5.4(a-d) | Measured temperature drift comparison (a), noise (b), PSR (c), and LR (d) of the proposed BGR. | p.3 | 4 | Results | — |
| Fig. 4.5.5(a-d) | Measured VBG of 10 chips (a), relationship of trimming codes (b), and histograms of VBG (c, d). | p.3 | 3.5, 4 | Results | — |
| Fig. 4.5.6 | Performance summary and comparison with state-of-the-art bandgap references. | p.3 | 4 | Results | — |
| Fig. 4.5.7(a-c) | Die micrograph (a), current consumption breakdown (b), and performance comparison (c). | p.3 | 4 | Results | — |

**수식 목록:**
| 식 | 쪽 | 무엇을 나타내는지 한 줄 |
|---|---|---|
| VCTAT = VEg0 - AT² - BT | p.1 | VCTAT의 온도에 대한 2차 테일러 전개 근사식 |
| α(T)·VPTAT = AT² + BT | p.1 | VCTAT의 비선형성을 보상하기 위해 요구되는 2차 PTAT 합성식 |
| VBG = VCTAT + α(T)·VPTAT = VEg0 | p.1 | 곡률 보상을 통해 완성된 최종 BGR 출력 전압 안정화 식 |
| Rx = R1 / (2 - D) | p.1, p.2 | 듀티 사이클 D에 따른 DCR Rx의 등가 저항 식 (Fig. 4.5.2(a)) |
| α(T)·VPTAT 유도식 | p.2 | RS(1차 항) 및 RR(2차 항) 독립 조절 노브를 보이는 비선형 PTAT 전압 식 (Fig. 4.5.2(c)) |
| ΔCode2 비례식 | p.3 | 1차 트리밍 코드와 2차 트리밍 코드 간의 선형 상관관계 식 (Fig. 4.5.3(b)) |

## 6. 참고문헌 (논문 reference list 원문)
[1] Y. Li et al., "Compact PNP BJT-Based Temperature Sensor and Sub-1-V Bandgap Reference for SoC Applications in 4-nm FinFET," IEEE JSSC, vol. 60, no. 8, pp. 2842-2853, Aug. 2025. http://doi.org/10.1109/JSSC.2024.3524245
[2] C.-W. U et al., "Sub-μW Auto-Calibration Bandgap Voltage Reference with 1σ Inaccuracy of ± 0.12% Within − 40°C to 120°C," IEEE JSSC, vol. 59, no. 2, pp. 540-550, Feb. 2024. http://doi.org/10.1109/JSSC.2023.3294996
[3] S. Huang et al., "A Sub-1 ppm/°C Bandgap Voltage Reference with High-Order Temperature Compensation in 0.18-μm CMOS Process," IEEE TCAS-I, vol. 69, no. 4, pp. 1408-1416, April 2022. http://doi.org/10.1109/TCSI.2021.3139908
[4] J. -H. Boo et al., "A Single-Trim Switched Capacitor CMOS Bandgap Reference with a 3σ Inaccuracy of +0.02%, −0.12% for Battery-Monitoring Applications," IEEE JSSC, vol. 56, no. 4, pp. 1197-1206, April 2021. http://doi.org/10.1109/JSSC.2020.3044165
[5] K. Chen et al., "A 1.16-V 5.8-to-13.5-ppm/°C Curvature-Compensated CMOS Bandgap Reference Circuit with a Shared Offset-Cancellation Method for Internal Amplifiers," IEEE JSSC, vol. 56, no. 1, pp. 267-276, Jan. 2021. http://doi.org/10.1109/JSSC.2020.3033467
[6] G. Maderbacher et al., "A Digitally Assisted Single-Point-Calibration CMOS Bandgap Voltage Reference with a 3σ Inaccuracy of ±0.08% for Fuel-Gauge Applications," ISSCC, pp. 1-3, 2015. http://doi.org/10.1109/ISSCC.2015.7062946
[7] K. Leung et al., "A 2-V 23-μA 5.3-ppm/°C curvature-compensated CMOS bandgap voltage reference," IEEE JSSC, vol. 38, no. 3, pp. 561-564, March 2003. http://doi.org/10.1109/JSSC.2002.808328