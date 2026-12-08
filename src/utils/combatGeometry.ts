import Phaser from 'phaser';

export function bodyRect(body: Phaser.Physics.Arcade.Body): Phaser.Geom.Rectangle {
  return new Phaser.Geom.Rectangle(body.x, body.y, body.width, body.height);
}
