// The instructor's script. `say` is recorded; `text` is what the card shows.
// `hand` replaces the wording for a player without controllers. Every line
// belongs to a situation, so the lesson follows what the player really did.
export const mentor = 'Mack';
export const lines = {
  welcome: {
    title: 'Welcome to your bay',
    say: "Hey, welcome to Blood Works. I'm Mack, and I run this bay. No menus today. You're going to fix a car with your own two hands. That's her, right in front of you.",
    text: 'Look at the car in front of you.',
  },
  fit: {
    title: 'Fit the bay to you',
    say: "First, let's fit this place to you. Stretch one arm straight out in front, as far as it goes, and squeeze.",
    text: 'Stretch one arm straight out in front, then squeeze the trigger.',
    hand: 'Stretch one arm straight out in front, then pinch.',
  },
  cart: {
    title: 'Your tool cart',
    say: 'Perfect. This is your tool cart, and it stays in reach wherever you go. Too high or too low? The purple buttons change your height. When it feels right, push the big green one.',
    text: 'Purple buttons set your height. Push the green button when it feels right.',
  },
  grab: {
    title: 'Pick up the ratchet',
    say: 'Good. Now pick up the ratchet, the one with the glowing ring. Put your hand on the handle, then squeeze the grip button and keep holding it.',
    text: 'Reach for the glowing handle. Squeeze and hold the grip button.',
    hand: 'Reach for the glowing handle and close your hand. It stays until you open your palm.',
    sayHand:
      "Good. Now pick up the ratchet, the one with the glowing ring. Put your hand on the handle and close your fingers. It'll stay with you until you open your palm flat.",
  },
  stow: {
    title: 'Put it back',
    say: "That's all there is to holding a tool. Bring it back over the cart and let go. It finds its own spot.",
    text: 'Hold it over the cart, then let go.',
    hand: 'Hold it over the cart, then open your palm flat.',
  },
  'scan.take': {
    title: 'Take the scan tool',
    say: "Here's the job. The owner turns the key and nothing happens. Before we touch a bolt, we ask the car what's wrong. Grab the scan tool.",
    text: 'Pick up the scan tool from the cart.',
  },
  'scan.port': {
    title: 'Plug into the car',
    say: 'See the blue socket under the nose? Hold the scan tool against it until it finishes reading.',
    text: 'Hold the scan tool against the blue socket on the nose.',
  },
  'hood.open': {
    title: 'Open the hood',
    say: 'Low voltage. Let’s get in there. Take the front edge of the hood with an empty hand, and lift. The struts do the rest.',
    text: 'Grab the front edge with an empty hand and lift.',
  },
  'meter.take': {
    title: 'Take the multimeter',
    say: 'Never trust a code on its own. Test it. Pick up the yellow multimeter.',
    text: 'Pick up the yellow multimeter.',
  },
  'meter.touch': {
    title: 'Test the {part}',
    say: 'Rest the probes on the part, and hold still while it takes the reading.',
    text: 'Hold the probes on the {part} until the reading is done.',
  },
  'ratchet.take': {
    title: 'Take the ratchet',
    say: "There's our fault. It's coming out. Take the ratchet.",
    text: 'Pick up the ratchet. The {socket} mm socket is already fitted.',
  },
  'ratchet.turn': {
    title: 'Loosen bolt {bolt} of {bolts}',
    say: 'Set the socket on the glowing bolt. It clicks on by itself. Now swing the handle to the left, counterclockwise. When you run out of room, swing back and pull again.',
    text: 'Touch the socket to the glowing bolt, then swing the handle counterclockwise.',
  },
  'ratchet.next': {
    title: 'Loosen bolt {bolt} of {bolts}',
    say: "That's one. Same again on the next bolt.",
    text: 'Move to the next glowing bolt and swing counterclockwise.',
  },
  pull: {
    title: 'Pull the {part}',
    say: 'All loose. Take hold of it with an empty hand, and pull it clear.',
    text: 'Grab the {part} with an empty hand and pull it clear.',
  },
  mat: {
    title: 'Set it on the mat',
    say: 'Set the old one down on the mat.',
    text: 'Let go over the mat on your other side.',
  },
  'mat.hoist': {
    title: 'Leave it to the machine',
    say: 'That one’s too heavy to hang by hand. Set it on the mat, and let the machine take it.',
    text: 'Let go over the mat. The {tool} lifts it from there.',
  },
  crate: {
    title: 'Take the new part',
    say: "The new one's in the box beside it. Grab it. The price is on the label, and it comes out of the job.",
    text: 'Grab the box. {price} comes out of the job.',
  },
  'seat.take': {
    title: 'Pick up the {part}',
    say: 'Good as new. Pick it up off the mat.',
    text: 'Grab the {part} from the mat.',
  },
  seat: {
    title: 'Fit the {part}',
    say: "Now carry it over to the green ring and move it in. You'll feel it drop home.",
    text: 'Move it into the green ring. It drops into place.',
  },
  'torque.take': {
    title: 'Take the torque wrench',
    say: "Last bit of wrenching. Take the long one along the back. That's the torque wrench.",
    text: 'Pick up the long wrench at the back of the cart.',
  },
  'torque.turn': {
    title: 'Tighten bolt {bolt} of {bolts}',
    say: "Set it on the bolt, and pull clockwise this time. Stop when it clicks. That click means it's exactly tight enough.",
    text: 'Touch the socket to the bolt and swing clockwise until it clicks at {nm} Nm.',
  },
  'torque.next': {
    title: 'Tighten bolt {bolt} of {bolts}',
    say: 'Nice click. Now the next one.',
    text: 'Swing clockwise until it clicks at {nm} Nm.',
  },
  'hood.close': {
    title: 'Close the hood',
    say: 'Always close up after yourself. Reach up, and pull the red strap down.',
    text: 'Grab the red strap and pull it down.',
  },
  'dyno.go': {
    title: 'Prove the repair',
    say: "Now we prove it. Push the green button, and we'll put her on the rollers.",
    text: 'Push the green button to start the dyno.',
  },
  'dyno.lever': {
    title: 'Bring up the power',
    say: 'Take the red throttle lever, and slide it to the right until the needle sits in the green. Then hold it there.',
    text: 'Slide the red lever right. Hold the needle in the green for 2.4 seconds.',
  },
  'dyno.done': {
    title: 'She runs',
    say: "Listen to that. She's healthy. Push green to roll her back.",
    text: 'Push the green button to roll back into the bay.',
  },
  finish: {
    title: 'Sign it off',
    say: 'Green button one more time. That signs the work order, and gets you paid.',
    text: 'Push the green button to sign the order.',
  },
  paid: {
    title: 'You got paid',
    say: "That's a finished repair, start to finish. Not bad at all.",
    text: 'Repair complete.',
  },
  walk: {
    title: 'Walk the bay',
    say: "You're not bolted down, either. Push the left stick to walk, and tilt the right one to turn. Come over to the ring on the floor. The cart rolls after you.",
    text: 'Left stick walks, right stick turns. Walk to the ring on the floor.',
    hand: 'Make an L with thumb and finger, aim at the ring, then close your hand. Green button skips.',
    sayHand:
      "You're not bolted down, either. Make an L with your thumb and finger, point it at the ring on the floor, and close your hand. You'll land right there, and the cart rolls after you.",
  },
  tablet: {
    title: 'Your tablet',
    say: "One last thing. The blue button brings up your tablet. That's where upgrades, paint, your cars and your settings live. Press it now.",
    text: 'Press the blue button on the cart.',
  },
  away: {
    title: 'Put it away',
    say: 'Press it again to put it away.',
    text: 'Press the blue button again.',
  },
  done: {
    title: 'The bay is yours',
    say: "New work orders hang right in front of you. Pull one off the stand whenever you're ready. The bay's yours.",
    text: 'Pull a work order off the stand to begin.',
  },
  // First time only, while working through later orders.
  board: {
    title: 'Choose a work order',
    say: '',
    text: 'Pull one of the three clipboards toward you.',
  },
  lift: {
    title: 'Raise the car',
    say: "This one's underneath. Push the lift button, and I'll bring you down there with it.",
    text: 'Push the yellow LIFT UP button on the cart.',
  },
  inspect: {
    title: 'Inspect the {part}',
    say: 'No instrument for this one. Rest an empty hand on it and feel for wear.',
    text: 'Rest an empty hand on the {part}.',
  },
  'gauge.take': {
    title: 'Take the pressure gauge',
    say: 'This one needs numbers. Take the gauge.',
    text: 'Pick up the round gauge.',
  },
  'pliers.take': {
    title: 'Take the pliers',
    say: 'These are spring clips. Take the pliers.',
    text: 'Pick up the red pliers.',
  },
  'pliers.squeeze': {
    title: '{verb} clip {bolt} of {bolts}',
    say: 'Set the jaws on the clip, then squeeze.',
    text: 'Touch the clip with the jaws, then hold the trigger.',
    hand: 'Touch the clip with the jaws, then pinch and hold.',
  },
  'driver.take': {
    title: 'Take the screwdriver',
    say: 'Screws on this one. Take the screwdriver.',
    text: 'Pick up the screwdriver.',
  },
  'driver.twist': {
    title: '{verb} screw {bolt} of {bolts}',
    say: 'Set the tip on the screw, and twist your wrist. Turn back and go again, just like the real thing.',
    text: 'Touch the tip to the screw and twist {way}.',
  },
  'tool.take': {
    title: 'Take the {tool}',
    say: 'This next step needs something bigger. It’s at the front of the cart.',
    text: 'Pick up the {tool} from the front of the cart.',
  },
  'tool.touch': {
    title: '{action}',
    say: 'Hold it on the part, and keep it steady until the job is done.',
    text: 'Hold the {tool} on the {part} until it finishes.',
  },
  machine: {
    title: '{action}',
    say: 'That one takes a machine. Push the green button, and it does the heavy lifting.',
    text: 'The {tool} does this one. Push the green button.',
  },
  balance: {
    title: 'Balance the wheel',
    say: 'The orange dot is the heavy spot. Touch the dot straight across from it.',
    text: 'Orange marks the heavy spot. Touch the dot straight across.',
  },
  'balance.fit': {
    title: 'Hang the weight',
    say: 'That’s the one. Push green, and the weight goes on.',
    text: 'Push the green button to fit the {grams} g weight.',
  },
  'wire.lead': {
    title: 'Pick up a lead',
    say: 'Three leads on the left, three terminals on the right. Touch the marked lead.',
    text: 'Touch the marked lead on the left. {wires} of 3 are connected.',
  },
  'wire.pin': {
    title: 'Find its terminal',
    say: 'Now the terminal that gives the same reading.',
    text: 'Touch the marked terminal on the right.',
  },
  bench: {
    title: '{action}',
    say: 'This job has its own station. Your tablet has the details.',
    text: 'This station uses the tablet beside it.',
  },
  road: {
    title: 'Road test',
    say: 'Last check is on the road. Push green and pick a course.',
    text: 'Push the green button and choose a course.',
  },
  choose: {
    title: 'Find the fault',
    say: "Nobody knows what's wrong with this one. Point at a part, pull the trigger, and test it.",
    text: 'Push the green button for the component list.',
  },
};

/** The order a first repair goes through, for the progress bar. */
export const lesson = [
  'welcome',
  'fit',
  'cart',
  'grab',
  'stow',
  'scan.take',
  'scan.port',
  'hood.open',
  'meter.take',
  'meter.touch',
  'ratchet.take',
  'ratchet.turn',
  'ratchet.next',
  'pull',
  'mat',
  'crate',
  'seat',
  'torque.take',
  'torque.turn',
  'torque.next',
  'hood.close',
  'dyno.go',
  'dyno.lever',
  'dyno.done',
  'finish',
  'paid',
  'walk',
  'tablet',
  'away',
  'done',
];
