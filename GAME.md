# Gatecrash Rally: design

**One line:** a long rally where the back of the field is locked out at every gate, until one car is left.

## The race
- 36 cars, one road of about 19 km, six legs, four to six minutes. No laps.
- A gate closes each leg. It has 27, 19, 13, 8, 4 and finally 1 place. The shutter slams behind the last car that fits. Whoever is behind it is out.
- The dashboard always answers three questions: what place am I, would I get through right now, and by how many metres.
- A wrecked car is out on the spot. Every wreck is one fewer in front of the gate: when fewer cars are left than places, everybody who gets there is through. The last car still running has won.
- Coming through 27th is as good as first. Position is only worth what the next gate asks, so the last 300 m before a gate are where nitro is spent.

The road breathes: straights, sweeps, traffic and the run-up to each gate are 2 to 4.5 m wider on each side, with an extra lane line. Then it closes in again for the gate, tight bends, forks and bridges.

**Winning**: a moment at the gate in slow motion, then the car park behind the last gate. The car comes in, turns round on the handbrake and backs into the golden bay ("Winner parking only"), confetti goes off and the crowd jumps, and the result follows. Enter, Space, a tap or A on a pad skips it. It is the same wherever the race was won.

## Driving is the whole game
No items, no luck, nothing that saves the player and no elastic for the player's car. What you can do:
- **Slide** (hold through a bend): three charge steps, then a kick and nitro when you let go.
- **Nitro**: more speed while held. A burning car at full speed (over about 210 km/h) that hits another one solidly, from behind or from the side, flips it. A slower hit from behind spins it. A burning car hits like a heavier one, takes a third of the damage and is hard to turn, and a car that has just been spun is safe for five seconds.
- **Slipstream**: sit behind a car for speed and nitro. **Close calls** with traffic, **tricks** in the air and blue **cells** fill the tank too.
- **Steering**: nothing steers the player's car. Hands off, it goes straight on, bends and short cuts included; only walls, hits and a bent wheel turn it. To take the same bend as a rival it has more grip (`T.own`). Rivals do get help: the road takes part of each bend for them, they straighten by themselves, and the ones that want a short cut are led into it.
- **Short cuts**: gold signs that say what is coming. Shorter, but always at a price. Ten kinds: a winding dirt track, a barn, soft dunes on the beach, a jump over a ditch, three log hops, an old mine, a back alley full of crates, a market lane round a corner, a flyover that ends in the air, and a frozen lake. The car is never moved or turned by the game where the roads part or meet: you steer in and out yourself. A few rivals take them too: a new draw for each short cut, 4 to 20% of those still racing and never more than six by choice. Cars that like dirt go more often, and whoever took the last one seldom takes the next. The rest keep clear of the opening.
- **Jumps**: a ramp throws you for about a second, further the faster you go. Space in the air does a trick, and landing one gives a kick and nitro. Your place, the distance to the gate and SAFE count evenly along them.
- **Grass** slows you: to 80% of top speed on Rookie, 72% on Pro and 66% on Ace.
- **Parts**: after each gate the road splits into three painted lanes. The lane you drive through is the part you get.

## Crashes and damage
Hits are physics, not dice (`game/js/crash.js`): weight, speed and the point of contact decide who is pushed where and how far each car turns, and a shoved car can hit the next one. Steering against a spin catches it sooner. A shove works the same in both directions: rivals need a moment to collect themselves after a hit, just as a person does, and calm ones leave room for whoever is beside them. Weight counts for about half of what a scale would say, and the car that drives in nose first carries through a third harder. A side hit over 3 m/s breaks the other car's grip: it slides on, sideways, for up to 1.4 seconds, and longer on grass. Traffic that is hit flies, wrecks tumble, and both stay on the road as things to hit.
- **Damage** goes from 0 to 100 and comes from how hard a hit was. Small knocks are free, and one crash counts once. Eight sides of the car bend on their own.
- **Flipped:** a full-speed nitro hit throws the other car into the air, light ones higher than heavy ones. That costs it 30 damage on top of the hit and two seconds, and the one who did it drives on with hardly any speed lost and more nitro. A car that was already badly damaged is wrecked by it. Rivals do it to each other and now and then to the player, but only when they are angry, and they need a harder hit. Nobody can be flipped again for the first seconds afterwards.
- **Off the road:** a car that is shoved over the edge while it slides goes down the bank, into the sea or through the rail into a house front. That costs it 35 damage and about two seconds, and whoever did it gets nitro. Then it is back on the road, unless the damage finished it. It cannot happen in tunnels, on short cuts, next to forks or right at a gate, and only a shove does it: driving wide on your own never does. In town, on bridges and in tunnels you scrape a wall. In open country a low wooden fence runs along the edge: it gives, costs little and never spins you.
- **Stuck:** a car that holds the gas for about two seconds without moving, for example behind a wreck, is put back on the road. It works the same for everybody.
- **Weight you can see:** the two nearest rivals that differ from you carry a tag, HEAVIER in red or LIGHTER in green. RAM COMING warns of a burning car behind you.
- **Sound:** one dull crunch for the biggest knock of a moment. Many hits in a row grow quieter, other people's much more than your own, and the start stays in the background. The boost winds up and never thumps, so the two cannot be mixed up.
- A swerve that somebody means (the player, or an angry rival) passes on twice the shove of an accidental knock, and accidental knocks need twice the speed to push a car over.
- **What it does:** from 30 on the car gets slower (at most 9%), grips less and pulls to its bent side. From 45 it smokes, near the end it burns. At 100 it is a wreck.
- **It lasts** until the next gate, which repairs everything.
- The same rules hold for everybody. Rivals hurt each other slightly less than they hurt the player, or be hurt by the player, because they knock about all race long. A badly damaged rival keeps out of trouble, and angry ones go for weak cars.
- Targets: one to five wrecks a race, most of them in the first leg, and about ten to fifteen cars over the edge, the player less than once. A hard swerve into a rival near the edge should work about every second time on open road. A clean driver reaches a gate with 10 to 20 damage, a clumsy one often with more than 50. The player's own smoke never hides the road.

## Around it
Four roads and one new road a day (it changes at midnight by the player's clock, also while the game is open), three levels (Rookie, Pro, Ace), 24 war machines. Every gate you survive counts toward the next road and the next vehicle. Gates count as soon as the race ends or you leave it, and after a gate R asks before it starts again. The first race teaches with one hint at a time, each only once.

## The cars
Twenty-four war machines, each readable from behind at a glance: a hot hatch with a blown V8, a taxi with a jaw, a van with a wall of speakers, a monster truck, a police ram, a combine with a spiked drum, a hearse whose organ is the exhaust, an ambulance with saws, a garbage truck with teeth, a flame-throwing fire engine, a scorpion, a jet, a shark, a hot dog van, a swamp boat with a gator's jaws, a pirate ship, a circus cannon, a limousine with a drill, a tank, a steamroller, a crane with a wrecking ball, a spider, a bat and a dragon. All our own ideas, no characters from other games. They are Kenney's car bodies with bigger wheels and everything else welded on in `tools/war_cars.mjs`. Traffic stays plain, so you can tell it from rivals.
Each has its own size and weight in a crash, and some have a **nose** that takes less damage or a **bite** that does more. The camera sits higher behind tall ones, so the road stays in sight.

## Difficulty targets (tools/balance.mjs)
Rookie should be slightly challenging, not hard. Rivals start each race a little slower and are at full pace from the fourth leg on (9% on Rookie, 2.5% on Pro, none on Ace). A beginner who steers late should pass gate 1 in about two of three races. Rookie: a clumsy bot wins a third, a good one most races. Pro: a good bot wins a third. Ace: a good bot wins about one in eight.

## Look and sound
A flat-polygon arcade cabinet from 1993: about 400 lines, scaled up in whole pixels, ordered dither, few colours, one poster palette per leg so that the light moves from noon to night over a race. The dashboard and menus stay sharp. Cream, ink, red, gold and teal, like a rally plate. No neon. Music is written as notes and rendered in the browser; a second layer comes in near a gate or when you are not safe.

## Smooth and quiet
Rules run at 120 steps a second, frames blend between steps. In a race every screen refresh is drawn, menus less often, and a paused or hidden page draws nothing.
