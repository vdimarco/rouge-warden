# swing-gauntlet-verification Specification

## Purpose

Check each attempt, preserve reproducible evidence and allow an immediate rematch without disturbing rewards, input or the campaign.

## Requirements

### Requirement: Every playthrough is checked
Full Swing developer playtests SHALL capture the outcome of each playthrough and identify regressions against like runs.

#### Scenario: Repeated fights
- **WHEN** the desktop or phone layout completes three rounds then loses, and attempts the Gauntlet again
- **THEN** verify every round, payout and best round including retention after a shorter attempt

#### Scenario: Mobile pursuit
- **WHEN** the phone player swings to the street crew in portrait and landscape
- **THEN** check the rope and release in each approach and exercise touch combat through mission completion in both orientations

#### Scenario: Regression
- **WHEN** an attempt fails or a required result is missing
- **THEN** identify the case and fail the check even if other attempts passed
- **AND** keep comparable results for replay after a focused correction

### Requirement: Immediate rematch
After a Gauntlet knockout the player SHALL be able to start a new attempt directly from the results with a touch button or Enter on desktop.

#### Scenario: Retry during the fade
- **WHEN** a player chooses Retry while returning to safety
- **THEN** finish the move on the arena roof, reopen frame pacing checks, and begin round one with the normal hearts and opponents
- **AND** keep the prior best and credit the previous reward only once

#### Scenario: Continue exploring
- **WHEN** the player ignores the result or starts another job
- **THEN** the retry option disappears and the existing controls continue to work

#### Scenario: Last opponents in a group pull
- **WHEN** all remaining Gauntlet enemies are being pulled onto the roof
- **THEN** wait for landing damage and any surviving opponents before awarding the round or starting the next wave

#### Scenario: Fade reaches the endpoint through rounding
- **WHEN** nine 30 ms frames and frames of 15.3 and 14.7 ms complete a 300 ms knockout fade
- **THEN** finish the pending move once and clear the black screen before the next wave

#### Scenario: Concurrent final hits
- **WHEN** several blows land during the frame that reduces the hero to zero health
- **THEN** emit one knockout and pay the run only once

#### Scenario: Further exploration
- **WHEN** a full developer playtest succeeds
- **THEN** keep the fixed cases and try one more seed across three reaction speeds on the following pass
- **AND** after a failure keep its seed until the check succeeds

#### Scenario: Small landscape results
- **WHEN** a new player opens the direct Gauntlet link and loses on a 568 by 320 touch screen
- **THEN** go directly to the arena without the campaign movie and leave the result and Retry button unobstructed by the score, notices and training prompts
