import { AppController } from './app.controller.js';

describe('AppController', () => {
  it('reports that the backend is running', () => {
    const health = new AppController().getHealth();
    expect(health.status).toBe('ok');
    expect(Date.parse(health.timestamp)).not.toBeNaN();
    expect(health.uptime).toBeGreaterThan(0);
  });
});
