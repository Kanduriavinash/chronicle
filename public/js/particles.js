// Ambient Particle Starfield Background
// Renders glowing particles that float gently and react to cursor proximity.

class ParticleField {
  constructor(canvasId) {
    this.canvas = document.getElementById(canvasId);
    if (!this.canvas) return;

    this.ctx = this.canvas.getContext('2d');
    this.particles = [];
    this.mouse = { x: null, y: null, radius: 130 };
    
    this.resizeCanvas();
    this.initParticles();
    this.bindEvents();
    this.animate();
  }

  resizeCanvas() {
    this.width = this.canvas.width = window.innerWidth;
    this.height = this.canvas.height = window.innerHeight;
  }

  initParticles() {
    this.particles = [];
    // Adjust density based on screen size (roughly 1 particle per 15000 square pixels)
    const particleCount = Math.min(100, Math.floor((this.width * this.height) / 15000));
    
    for (let i = 0; i < particleCount; i++) {
      this.particles.push(this.createParticle(true));
    }
  }

  createParticle(randomY = false) {
    return {
      x: Math.random() * this.width,
      y: randomY ? Math.random() * this.height : this.height + 10,
      radius: 0.6 + Math.random() * 2.2,
      // Slow upward drift
      vy: -0.15 - Math.random() * 0.45,
      // Slight horizontal wave
      vx: -0.1 + Math.random() * 0.2,
      baseAlpha: 0.15 + Math.random() * 0.55,
      alpha: 0,
      flickerSpeed: 0.005 + Math.random() * 0.015,
      flickerPhase: Math.random() * Math.PI * 2,
      // Target velocities for mouse interaction
      targetVx: 0,
      targetVy: 0
    };
  }

  bindEvents() {
    window.addEventListener('resize', () => {
      this.resizeCanvas();
      this.initParticles();
    });

    window.addEventListener('mousemove', (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    });

    // Clear mouse position when cursor leaves window
    window.addEventListener('mouseout', () => {
      this.mouse.x = null;
      this.mouse.y = null;
    });
  }

  animate() {
    requestAnimationFrame(() => this.animate());
    
    this.ctx.clearRect(0, 0, this.width, this.height);
    
    // Determine color based on light/dark mode
    const isDarkTheme = document.documentElement.getAttribute('data-theme') === 'dark';
    const rgbColor = isDarkTheme ? '255, 255, 255' : '0, 0, 0';

    this.particles.forEach((p, idx) => {
      // 1. Update Flicker / Pulse opacity
      p.flickerPhase += p.flickerSpeed;
      const pulse = Math.sin(p.flickerPhase) * 0.12;
      p.alpha = Math.max(0.05, Math.min(1, p.baseAlpha + pulse));

      // 2. Mouse Repulsion Force
      if (this.mouse.x !== null && this.mouse.y !== null) {
        const dx = p.x - this.mouse.x;
        const dy = p.y - this.mouse.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < this.mouse.radius) {
          // Calculate force vector
          const force = (this.mouse.radius - dist) / this.mouse.radius;
          const forceX = (dx / dist) * force * 1.5;
          const forceY = (dy / dist) * force * 1.5;

          // Accelerate particle away from cursor
          p.targetVx += forceX;
          p.targetVy += forceY;
        }
      }

      // 3. Apply friction and inertia to forces
      p.targetVx *= 0.93;
      p.targetVy *= 0.93;

      // 4. Update coordinates
      p.x += p.vx + p.targetVx;
      p.y += p.vy + p.targetVy;

      // 5. Boundaries recycling
      if (p.y < -10) {
        this.particles[idx] = this.createParticle(false);
      } else if (p.x < -10) {
        p.x = this.width + 10;
      } else if (p.x > this.width + 10) {
        p.x = -10;
      }

      // 6. Draw glowing particle
      this.ctx.beginPath();
      
      if (p.radius > 1.5 && isDarkTheme) {
        // Add a soft glow effect for larger particles in dark mode
        const glow = this.ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius * 2);
        glow.addColorStop(0, `rgba(${rgbColor}, ${p.alpha})`);
        glow.addColorStop(1, `rgba(${rgbColor}, 0)`);
        this.ctx.fillStyle = glow;
        this.ctx.arc(p.x, p.y, p.radius * 2, 0, Math.PI * 2);
      } else {
        this.ctx.fillStyle = `rgba(${rgbColor}, ${p.alpha})`;
        this.ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      }
      
      this.ctx.fill();
    });
  }
}

// Initialize on load
window.addEventListener('load', () => {
  new ParticleField('ambient-particles');
});
