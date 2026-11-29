## ADDED Requirements

### Requirement: PS1 and N64 looks
Riftwalk SHALL offer three looks: Normal, PS1 and N64. A Look control in the top bar and the L key SHALL go round them
in that order, and the control SHALL name the look in use. `?look=normal`, `?look=ps1` and `?look=n64` SHALL pick one
for the visit. A choice SHALL be kept for the next visit. Until the visitor chooses, the Home world SHALL open in PS1
and every other place SHALL be Normal. PS1 SHALL draw at 240 lines on the short side with 15-bit colour, the PS1 GPU's
4x4 dither and sharp blocks. N64 SHALL draw at 240 lines with 15-bit colour, a dither that its filter removes again,
and a soft, smooth scale-up. The looks SHALL keep the brightness of the normal look within the rounding of 15-bit
colour. The top bar's controls SHALL fit at 320, 390 and 1280 px wide.

#### Scenario: Change the look
- **WHEN** the visitor presses L in the alley
- **THEN** the picture turns to PS1 blocks with dither, and the Look control reads PS1

#### Scenario: Home in PS1
- **WHEN** a visitor who never chose a look opens the Home world
- **THEN** the house draws in the PS1 look

#### Scenario: The choice is kept
- **WHEN** the visitor chooses N64 and comes back later
- **THEN** Riftwalk opens in N64
