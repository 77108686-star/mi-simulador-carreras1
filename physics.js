class RealisticCarPhysics {
  constructor() {
    // Propiedades físicas reales (estilo GT3 / Deportivo)
    this.mass = 1350; // kg
    this.wheelBase = 2.65; // metros
    this.cgHeight = 0.52; // altura del centro de gravedad
    this.dragCoeff = 0.32; // resistencia aerodinámica
    this.downforceCoeff = 1.8; // carga aerodinámica

    // Estado del vehículo
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, z: 0 }; // velocidad en el mundo
    this.heading = 0; // ángulo del chasis (radianes)
    this.angularVel = 0;
    this.steerAngle = 0;

    // Motor y transmisión
    this.rpm = 1000;
    this.maxRpm = 8200;
    this.gear = 1; // 0 = Reversa, 1-6 = Marchas
    this.gearRatios = [-3.2, 3.1, 2.1, 1.55, 1.22, 1.0, 0.84];
    this.finalDrive = 3.7;
  }

  reset() {
    this.pos = { x: 0, y: 0, z: 0 };
    this.vel = { x: 0, z: 0 };
    this.heading = 0;
    this.angularVel = 0;
    this.rpm = 1000;
    this.gear = 1;
  }

  update(dt, inputs) {
    // Suavizado de dirección según velocidad (más precisa a alta velocidad)
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const maxSteer = Math.max(0.12, 0.55 - speed * 0.006);
    const targetSteer = (inputs.left - inputs.right) * maxSteer;
    this.steerAngle += (targetSteer - this.steerAngle) * Math.min(1, dt * 10);

    // Vectores locales del auto (adelante y derecha)
    const forwardX = Math.sin(this.heading);
    const forwardZ = Math.cos(this.heading);
    const rightX = Math.cos(this.heading);
    const rightZ = -Math.sin(this.heading);

    // Velocidad longitudinal (avance) y lateral (derrape)
    let vLong = this.vel.x * forwardX + this.vel.z * forwardZ;
    let vLat = this.vel.x * rightX + this.vel.z * rightZ;

    // Caja de cambios automática inteligente
    const wheelRpm = Math.abs(vLong) * 60 / (2 * Math.PI * 0.33) * this.gearRatios[this.gear] * this.finalDrive;
    this.rpm = Math.max(1000, Math.min(this.maxRpm, wheelRpm + inputs.throttle * 1200));

    if (this.rpm > 7600 && this.gear < 6 && vLong > 5) this.gear++;
    if (this.rpm < 3200 && this.gear > 1) this.gear--;

    // Curva de torque del motor
    const torqueCurve = Math.sin((this.rpm / this.maxRpm) * Math.PI * 0.85) * 480;
    const driveForce = inputs.throttle * torqueCurve * this.gearRatios[this.gear] * this.finalDrive / 0.33;

    // Frenado y resistencia aerodinámica
    const brakeForce = inputs.brake * 14000 * Math.sign(vLong || 1);
    const aeroDrag = 0.5 * 1.225 * this.dragCoeff * 2.1 * vLong * Math.abs(vLong);
    const rollingRes = vLong * 18;

    // Fuerza longitudinal total
    let fLong = driveForce - aeroDrag - rollingRes;
    if (Math.abs(vLong) > 0.2) fLong -= brakeForce;
    else if (inputs.brake > 0 && inputs.throttle === 0) fLong = -2500; // Reversa suave

    // Transferencia dinámica de peso y agarre lateral (Pacejka simplificado)
    const downforce = 0.5 * 1.225 * this.downforceCoeff * speed * speed;
    const normalLoad = (this.mass * 9.81) + downforce;
    const gripFactor = inputs.handbrake ? 0.35 : 1.05; // Freno de mano suelta la trasera
    const maxLatGrip = normalLoad * gripFactor;

    // Fricción lateral (evita que el auto patine como en hielo, permite drift controlado)
    let fLat = -vLat * this.mass * 6.5;
    if (Math.abs(fLat) > maxLatGrip) {
      fLat = Math.sign(fLat) * maxLatGrip;
    }

    // Rotación del chasis (guiñada / yaw)
    if (Math.abs(vLong) > 0.5) {
      const turnRadius = this.wheelBase / Math.sin(this.steerAngle || 0.0001);
      const targetAngularVel = (vLong / turnRadius) * (inputs.handbrake ? 1.45 : 1.0);
      this.angularVel += (targetAngularVel - this.angularVel) * Math.min(1, dt * 8);
    } else {
      this.angularVel *= 0.8;
    }

    this.heading += this.angularVel * dt;

    // Aceleraciones finales
    const accelLong = fLong / this.mass;
    const accelLat = fLat / this.mass;

    vLong += accelLong * dt;
    vLat += accelLat * dt;

    // Reconstruir velocidad en coordenadas del mundo
    this.vel.x = forwardX * vLong + rightX * vLat;
    this.vel.z = forwardZ * vLong + rightZ * vLat;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    return {
      speedKmh: Math.round(Math.abs(vLong) * 3.6),
      rpm: Math.round(this.rpm),
      gear: vLong < -0.5 ? 'R' : this.gear,
      rollAngle: Math.max(-0.08, Math.min(0.08, accelLat * 0.004)), // Inclinación de carrocería en curvas
      pitchAngle: Math.max(-0.05, Math.min(0.05, -accelLong * 0.003)) // Cabeceo al frenar/acelerar
    };
  }
}
