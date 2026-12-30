# GridGuard

**Can you spot a false smart meter reading from the substation?**

GridGuard is an interactive 3D simulation of a 230 V power grid serving four houses. Change one meter’s report and watch the dashboard compare it with the current measured at the feeder. The simulation identifies the suspect meter, estimates the missing current, and shows how the correction affects billing.

## Run locally

1. Download or clone the repository.
2. Open `grid_guard.html` in Chrome or Edge.
3. Look for the green **GRID NORMAL — KCL HOLDS** indicator.

The simulation runs offline in a single HTML file with CSS and JavaScript. No installation, build step, or local server is required.

## Try the demo

Drag the 3D view to rotate the grid. Select **Spin off** to pause rotation while you follow the readings.

1. Select **Hack House 3 — Fake Reading**. Meter 3 reports 1 A while its house still draws 5 A. Watch the mismatch graph rise to about 4 A and check the billing table for the backup reading.
2. Select **Restore Meter 3**. The graph returns to the green tolerance band.
3. Select **Hack House 3 — Fake Shutdown**. Meter 3 reports zero. The mismatch rises to about 5 A, and the simulation rejects the shutdown command. The breaker stays closed.
4. Select **Reset demo** to clear the graph, timer, and bill.

### Expected readings

| Scenario | Feeder current | Meter 3 report | Sum of all reports | Mismatch |
| --- | ---: | ---: | ---: | ---: |
| Normal | 18 A | 5 A | 18 A | 0 A |
| False reading | 18 A | 1 A | 14 A | 4 A |
| False shutdown | 18 A | 0 A | 13 A | 5 A |

These are ideal values. Each simulated meter adds up to ±0.05 A of noise, so live readings vary slightly.

## How detection works

**1. Check the current balance.** Kirchhoff’s current law says the current entering a junction equals the current leaving it. Four times per second, GridGuard calculates the difference between the trusted feeder reading and the four house reports.

```text
Δ = feeder current − sum of reported house currents
```

The five meters can introduce a combined error of up to 0.25 A. GridGuard flags a mismatch when `|Δ| > 0.50 A`.

**2. Identify the suspect meter.** The mismatch tells us how much current is unaccounted for. To locate the source, GridGuard adds the mismatch to each report in turn and compares the result with the current predicted by Ohm’s law.

```text
expected current  = voltage / load resistance
corrected current = reported current + Δ
score             = |corrected current − expected current|
```

The meter with the lowest score is the closest match. In the false reading demo, adding 4 A to Meter 3’s report gives 5 A. That matches the expected current for House 3, where `230 V / 46 Ω = 5 A`.

**3. Correct the bill.** GridGuard uses the expected current for the flagged house. At ₹8 per kWh, the 1 A report would produce a charge of ₹1.84 for one hour. The 5 A backup gives the correct charge of **₹9.20**, preventing a ₹7.36 undercharge.

## Simulation results and limits

The project report records 20,000 simulated trials per scenario with random meter noise. It reports zero false alarms during normal operation and correct identification of Meter 3 in every trial of both attack scenarios.

These results depend on a trusted feeder meter, a constant supply voltage, known resistive loads, and one incorrect report at a time. A current mismatch alone cannot distinguish tampering from a faulty sensor. The simulation does not model real meter communication protocols or changing household loads.

## Project team

Nisha Jadhav, Ojas Bhagat, Salman Shaikh, Tanmay Ramteke, Karan Lahare, Aditya Misal, and Kalindi Shende

**Faculty guide** · Professor Ashwini Baviskar
