## ADDED Requirements

### Requirement: PS1 and N64 looks
Riftwalk SHALL offer three looks: Normal, PS1 and N64. A Look control in the top bar and the L key SHALL go round them
(PS1, N64, Normal, PS1), and the control SHALL name the look in use. `?look=normal`, `?look=ps1` and `?look=n64` SHALL pick one
for the visit. A choice SHALL be kept for the next visit. Until the visitor chooses, every place (the alley and
every world) SHALL open in PS1. PS1 SHALL draw at 240 lines on the short side with 15-bit colour, the PS1 GPU's
4x4 dither and sharp blocks. N64 SHALL draw at 240 lines with 15-bit colour, a dither that its filter removes again,
and a soft, smooth scale-up. The looks SHALL keep the brightness of the normal look within the rounding of 15-bit
colour. The top bar's controls SHALL fit at 320, 390 and 1280 px wide.

#### Scenario: Change the look
- **WHEN** the visitor presses L in the alley in the PS1 look
- **THEN** the picture turns soft (N64), and the Look control reads N64

#### Scenario: PS1 by default
- **WHEN** a visitor who never chose a look enters the alley, or goes through a door into a world
- **THEN** the place draws in the PS1 look, and the Look control reads PS1

#### Scenario: The choice is kept
- **WHEN** the visitor chooses N64 and comes back later
- **THEN** Riftwalk opens in N64
