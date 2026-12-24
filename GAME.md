# Gatecrash Rally: design

**One line:** a long rally where the back of the field is locked out at every gate, until one car is left.

## The race
- 24 cars, one road of about 19 km, six legs, four to six minutes. No laps.
- A gate closes each leg. It has 18, 13, 9, 6, 3 and finally 1 place. The shutter slams behind the last car that fits. Whoever is behind it is out.
- The dashboard always answers three questions: what place am I, would I get through right now, and by how many metres.
- Coming through 18th is as good as first. Position is only worth what the next gate asks, so the last 300 m before a gate are where nitro is spent.

## Driving is the whole game
No items, no luck, nothing that saves the player and no elastic for the player's car. What you can do:
- **Slide** (hold through a bend): three charge steps, then a kick and nitro when you let go.
- **Nitro**: more speed while held. A burning car that hits another from behind spins it. A burning car cannot be spun, and a car that has just been spun is safe for five seconds.
- **Slipstream**: sit behind a car for speed and nitro. **Close calls** with traffic, **tricks** in the air and blue **cells** fill the tank too.
- **Short cuts**: gold signs. Shorter, rougher and narrower; the ditch needs speed.
- **Parts**: after each gate the road splits into three painted lanes. The lane you drive through is the part you get.

## Around it
Four roads and one new road a day, three levels (Rookie, Pro, Ace), 12 vehicles. Every gate you survive counts toward the next road and the next vehicle. The first race teaches with one hint at a time, each only once.

## Difficulty targets (tools/balance.mjs)
Rookie: a clumsy bot wins a third, a good one most races. Pro: a good bot wins a third. Ace: a good bot wins about one in eight.

## Look and sound
A flat-polygon arcade cabinet from 1993: about 400 lines, scaled up in whole pixels, ordered dither, few colours, one poster palette per leg so that the light moves from noon to night over a race. The dashboard and menus stay sharp. Cream, ink, red, gold and teal, like a rally plate. No neon. Music is written as notes and rendered in the browser; a second layer comes in near a gate or when you are not safe.

## Smooth and quiet
Rules run at 120 steps a second, frames blend between steps. In a race every screen refresh is drawn, menus less often, and a paused or hidden page draws nothing.
