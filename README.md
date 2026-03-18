# 2-DOF Ball Balancing Platform (PID + Physics)

This project simulates a real-time ball-balancing platform with:
- **1 fixed degree of freedom** (platform vertical position fixed)
- **2 active degrees of freedom** (tilt around X and Z)
- **Physics simulation** using `cannon-es`
- **3D rendering** using `three.js`
- **PID controller** to stabilize the ball to the center (or any target X/Z)
- **Drag-and-drop ball repositioning** with the mouse

## Run

Because this app uses ES modules, run it with a local HTTP server.

From this folder:

```bash
python3 -m http.server 5500
```

Open:

```text
http://localhost:5500
```

## Controls

- **Drop Ball**: drops the ball from a random location above the plate
- **Center Ball**: resets the ball near center
- **PID ON/OFF**: enable/disable feedback control
- **Target X / Target Z**: desired setpoint
- **Kp / Ki / Kd**: PID gains
- **Max Tilt**: tilt saturation limit (degrees)
- **Drag ball** directly in 3D view to move it

## Notes

- The PID loop controls platform tilt to minimize position error.
- Integrator wind-up is clamped for stability.
- Use smaller `Kp/Kd` if oscillations are too strong.
