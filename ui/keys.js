// Every control, in one list: the menu's page and test/controls.mjs read it. A new key goes here too.
// Only what is needed while driving gets a key: a setting gets a row in the menu's Settings instead (main.js pages), so a key hit by accident changes none.
export const LIST = [
  ['Driving', [
    ['Throttle', 'W or ↑', 'right trigger'],
    ['Brake, and reverse from a stop', 'S or ↓', 'left trigger'],
    ['Steer', 'A D or ← →', 'left stick'],
    ['Handbrake', 'Space', 'A'],
    ['Gear up, gear down', 'Q, E', 'B, X'],
    ['Clutch', 'Shift', 'left bumper'],
    ['Back on the road', 'R', 'Y'],
  ]],
  ['Looking', [
    ['Next camera view', 'V', 'right bumper'],
    ['Look left, look right', 'Z, X', 'right stick'],
    ['Look behind', 'Z and X', 'right stick down'],
    ['Look round, closer, further', 'drag the mouse, wheel', ''],
  ]],
  ['The car', [
    ['Turn signals, left and right', ', and .', 'left and right on the cross'],
    ['Hazard lights', '/', 'in Settings'],
    ['Lights: auto, low, side, off', 'I', 'up on the cross'],
    ['High beam', 'Y', 'right stick, pressed'],
    ['Horn', 'J', 'left stick, pressed'],
    ['Wipers', 'in Settings', 'down on the cross'],
  ]],
  ['The game', [
    ['Map, and the time laps on it', 'M', 'view button'],
    ['The book of the story', 'B', 'in the menu'],
    ['Hear who calls', 'Enter, or just stop', 'just stop'],
    ['Pause, settings, change car', 'Esc', 'menu button'],
    ['Start a time lap again', 'Esc, then Start again', 'menu button, then the row'],
    ['Join a friend\'s race, go to its start', 'Enter', 'menu button, then the row'],
    ['In a menu: choose, go back', 'Enter, Esc', 'A, B'],
  ]],
];
