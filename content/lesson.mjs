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
  'scan.port': {
    title: 'Plug into the car',
    say: 'See the blue socket under the nose? Hold the scan tool against it until it finishes reading.',
    text: 'Hold the scan tool against the blue socket on the nose.',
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
  'fluid.out': {
    title: 'Drain the {part}',
    say: 'This one gets wet. Push green, and we’ll roll over to the fluid station.',
    text: 'Push the green button to go to the fluid station.',
  },
  'fluid.in': {
    title: 'Refill the {part}',
    say: 'Time for the fresh stuff. Push green, and we’ll go fill it.',
    text: 'Push the green button to go and refill it.',
  },
  'fluid.drain': {
    title: 'Drain it first',
    say: 'Old fluid out first. Pull the red lever down, and hold it until the glass runs dry.',
    text: 'Grab the red lever and hold it down until the glass is empty.',
  },
  'fluid.grade': {
    title: 'Pick the right bottle',
    say: 'Check the grade before you pour. The right one is marked.',
    text: 'Touch the marked grade in front of the glass.',
  },
  'fluid.pour': {
    title: 'Tip the jug',
    say: 'Now lift the jug to pour, and watch the glass. Let go when it reaches the green rings.',
    text: 'Grab the jug and lift. Let go when the level is between the green rings.',
  },
  'fluid.stop': {
    title: 'Right there',
    text: 'Between the rings. Let go of the jug.',
  },
  'fluid.settle': {
    title: 'Closing the line',
    text: 'Wait for the flow to stop and the level to settle.',
  },
  'fluid.over': {
    title: 'A little too much',
    say: 'A bit too much. Draw some back off with the minus button on your tablet.',
    text: 'Open the tablet and use its minus button to draw some off.',
  },
  'fluid.bleed': {
    title: 'Pump out the air',
    say: 'There is air in the line. Push the red plunger, let it come back, and push it again.',
    text: 'Push the red plunger and let it spring back until the air is out.',
  },
  'fluid.seal': {
    title: 'Seal it up',
    say: 'That’s the one. Push green to close it up.',
    text: 'Push the green button to close the line.',
  },
  'meter.dial': {
    title: 'Set the dial',
    say: 'Set the meter before you touch anything. Tap the marked range on the dial.',
    text: 'Touch the marked range on the meter’s dial.',
  },
  'meter.black': {
    title: 'Black lead first',
    say: 'Take the black probe out of its holder, and carry it to the marked jack.',
    text: 'Grab the black probe and let go of it at the marked jack.',
  },
  'meter.red': {
    title: 'Now the red lead',
    say: 'Now the red one, to the other side.',
    text: 'Grab the red probe and let go of it at the marked jack.',
  },
  'meter.wait': {
    title: 'Watch the number',
    text: 'Let the reading settle.',
  },
  'meter.feed': {
    title: 'No supply here',
    say: 'There is nothing coming in here, so the fault is further back. Test the battery, the fuse and the harness first.',
    text: 'The supply is low. Test the battery, fuse and harness first.',
  },
  'meter.log': {
    title: 'That’s your reading',
    say: 'There’s your number. Push green to write it down.',
    text: 'Push the green button to log it.',
  },
  'meter.done': {
    title: 'Logged',
    text: 'The result is on the work order. The tablet takes you back to the car.',
  },
  bench: {
    title: '{action}',
    say: 'This job has its own station. Your tablet has the details.',
    text: 'This station uses the tablet beside it.',
  },
  cart: {
    title: 'Your tool cart',
    say: 'Perfect. This is your tool cart, and it follows you around. The purple buttons change your height. When it feels right, push the big green one.',
    text: 'Purple buttons set your height. Push the green button when it feels right.',
  },
  'key.first': {
    title: 'Turn the key',
    say: "Now, let's hear her. See the key on the corner of the cart? Put your hand on it, squeeze the grip, and give it a turn.",
    text: 'Put your hand on the key, squeeze the grip and turn your wrist.',
    hand: 'Close your hand on the key and turn your wrist.',
    sayHand:
      "Now, let's hear her. See the key on the corner of the cart? Close your hand on it, and give it a turn.",
  },
  'key.listen': {
    title: 'What does she say?',
    say: "Before you touch anything, listen. Turn the key, and hear what's wrong.",
    text: '“{complaint}” Turn the key and listen.',
  },
  'scan.take': {
    title: 'Take the scan tool',
    say: "Hear that clicking? She wants to start, but there's no strength behind it. Let's ask the car. Reach for the scan tool with the glowing ring, squeeze the grip, and keep holding.",
    text: '{sound}. Hold the grip on the glowing scan tool.',
    hand: '{sound}. Close your hand on the scan tool. It stays until you open your palm.',
    sayHand:
      "Hear that clicking? She wants to start, but there's no strength behind it. Let's ask the car. Close your hand on the scan tool. It'll stay with you until you open your palm flat.",
  },
  'hood.open': {
    title: 'Open the hood',
    say: 'Low voltage. Let go of the scan tool over the cart, it finds its own spot. Then take the front edge of the hood with an empty hand, and lift.',
    text: 'Put the tool back over the cart. Grab the front edge of the hood and lift.',
  },
  'torque.next': {
    title: 'Tighten bolt {bolt} of {bolts}',
    say: 'Nice click. One more.',
    text: 'Swing clockwise until it clicks at {nm} Nm.',
  },
  'key.again': {
    title: 'Start her up',
    say: 'This is the good part. Hands clear, and turn that key.',
    text: 'Everything is back on. Turn the key and listen.',
  },
  'hood.close': {
    title: 'Close the hood',
    say: 'Ha! Listen to that. That was you. Now reach up, take the red strap, and close her up.',
    text: 'Grab the red strap and pull it down.',
  },
  'dyno.go': {
    title: 'Prove the repair',
    say: "Now we prove it. Push the green button, and we'll put her on the rollers.",
    text: 'Push the green button to start the dyno.',
  },
  finish: {
    title: 'Sign it off',
    say: 'Green button one more time. That signs the work order, and gets you paid.',
    text: 'Push the green button to sign the order.',
  },
  tablet: {
    title: 'Your tablet',
    say: "One last thing. The blue button brings up your tablet. That's where upgrades, your cars and your settings live. Press it now.",
    text: 'Press the blue button. Press it again to put the tablet away.',
  },
  // After the lesson: the calls, choices and drives of every later order.
  call: {
    title: 'Make the call',
    say: "Now it's your turn to think. Three suspects on the stand. Remember what the engine told you, and what the owner said. Pull the one you'd put money on.",
    text: '“{complaint}”',
  },
  choice: {
    title: 'Your car, your call',
    say: 'She passed. You can hand her back now, or take her out first and feel what you fixed. Customers tip for that.',
    text: 'Hand it back now, or prove it on the road for a tip. Pull a card.',
  },
  road: {
    title: 'Take it for a drive',
    say: 'This one has to be proven on the road. Pull a course off the stand, and get in.',
    text: 'Pull a course off the stand to get in.',
  },
  'drive.start': {
    title: 'Take the wheel',
    say: 'Both hands on the wheel. Right trigger is gas, left is brake. That ghost ahead is this same car, the way it came in. Go and catch it.',
    text: 'Hold the wheel. Right trigger: gas. Left trigger: brake. Catch your ghost.',
    hand: 'Close your hands on the wheel to drive. Let go to brake. Catch your ghost.',
    sayHand:
      'Close your hands on the wheel, and she goes. Let go, and she slows down. That ghost ahead is this same car, the way it came in. Go and catch it.',
  },
  'drive.go': { title: 'Drive', say: '', text: 'Pass four of the six gates.' },
  'drive.done': {
    title: 'That was your repair',
    say: 'Feel the difference? You did that. Green rolls her home. Amber runs it again.',
    text: '{change}',
  },
  'drive.missed': {
    title: 'Too many missed gates',
    say: 'Close, but she needs four gates to pass. Press the amber button and give it another go.',
    text: 'Pass four of the six gates. The amber button runs it again.',
  },
  receipt: { title: 'Paid', say: '', text: 'The customer has the keys.' },
  'body.take': {
    title: 'Take the {tool}',
    say: 'Bodywork. The tool is on the front of the cart. Take it, and stand back a little.',
    text: 'Pick up the {tool} from the front of the cart.',
  },
  'body.sand': {
    title: 'Sand it back',
    say: 'Hold the trigger, and run it along the amber rings, end to end. Take the old paint right back.',
    text: 'Hold the trigger and sweep along the amber rings, end to end.',
    hand: 'Pinch and sweep along the amber rings, end to end.',
  },
  'body.spray': {
    title: 'Lay the color: {paint}',
    say: 'Now the good part. The lift buttons pick your color. Then hold the trigger, and sweep in one smooth pass.',
    text: 'LIFT buttons change the color. Hold the trigger and sweep the whole side.',
    hand: 'LIFT buttons change the color. Pinch and sweep the whole side.',
  },
  'body.polish': {
    title: 'Bring back the shine',
    say: 'Hold the trigger, and work the pad across the chrome until it shines.',
    text: 'Hold the trigger and sweep across the amber rings.',
    hand: 'Pinch and sweep across the amber rings.',
  },
  'body.weld': {
    title: 'Close the metal',
    say: 'Rust has eaten right through here. Hold the trigger, and run a bead along the rail.',
    text: 'Hold the trigger and run a bead along the amber rings.',
    hand: 'Pinch and run a bead along the amber rings.',
  },
  'tune.kit': {
    title: 'More power, please',
    say: 'This customer wants more than stock. Push green, and we’ll fit a performance kit.',
    text: '{hp} of {goal} hp. Push the green button to fit a performance kit.',
  },
  tune: {
    title: 'Find the sweet spot',
    say: 'Now trim the map with the lift buttons. Watch the horsepower. Too far, and it falls away again.',
    text: '{hp} of {goal} hp. Trim the map with the LIFT buttons.',
  },
  choose: {
    title: 'Find the fault',
    say: "Nobody knows what's wrong with this one. Test what you suspect, and trust your ears.",
    text: 'Push the green button for the component list.',
  },
};

/** The order a first repair goes through, for the progress bar. */
export const lesson = [
  'welcome',
  'fit',
  'cart',
  'key.first',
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
  'key.again',
  'hood.close',
  'dyno.go',
  'dyno.lever',
  'dyno.done',
  'finish',
  'paid',
  'walk',
  'tablet',
  'done',
];
