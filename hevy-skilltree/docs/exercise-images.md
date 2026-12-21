# Skilltree exercise image audit

Searched the built-in Hevy exercise templates for all 122 skills and alternate names. Excluded custom templates. Verified that the 44 candidate thumbnail URLs loaded in Chrome without credentials in the image requests. The catalogue search used the existing Hevy connector. Search results are ranked and limited, so an unmatched skill can be revisited. Public image access may change.

| Pathway | Match | Review | Original |
| --- | ---: | ---: | ---: |
| Vertical pull | 5 | 2 | 8 |
| Horizontal pull | 2 | 1 | 17 |
| Core | 10 | 1 | 13 |
| Vertical push | 5 | 1 | 14 |
| Horizontal push | 5 | 0 | 17 |
| Legs | 8 | 4 | 9 |
| **Total** | 35 | 9 | 78 |

**Match** means the thumbnail represents the movement well enough to identify the node. Some depict a starting position. **Review** flags a related template with a visible difference. Use original art for these until reviewed. **Original** means no suitable candidate surfaced. These are visual decisions only. Never infer a history mapping from a similar picture.

## Display plan

- Use the template ID to resolve a current `thumbnail_url` when available. The existing connector supplied the URLs. Confirm the app's [API response](https://developers.hevy.com/docs) and permitted usage under [Hevy's developer terms](https://developers.hevy.com/terms) before release. Keep third-party assets out of the repository.
- Fit the entire image inside a white circular inset with about 6 px padding on a 78 px node. Keep the pathway ring, milestone star and achievement mark outside the image. Avoid cropping hands, feet and equipment. Use an empty alt attribute because the node already has an accessible name.
- For missing, null or broken URLs, use an original SVG pose with simple grayscale anatomy and a small muscle accent. Start with shared equipment shapes and distinguish variants through body position, elbow angle and leg extension. Keep the same backing in both themes.
- First illustrate the remaining simplified-tree skills, then the remaining full tree. Keep the image lookup independent of achievements. Use a pathway symbol while original art is in progress.

## Individual decisions

### Vertical pull

| Skill | Decision | Hevy template | Template ID | Visual note |
| --- | --- | --- | --- | --- |
| Dead hang | Match | Dead Hang | `B9380898` | — |
| Scapular pull-up | Match | Scapular Pull Ups | `C7AE420A` | — |
| Assisted chin-up | Review | Chin Up (Assisted) | `D23C609B` | Machine support instead of band or foot assistance. |
| Pull-up | Match | Pull Up | `1B2B1E7C` | — |
| Chin-up | Match | Chin Up | `29083183` | — |
| Chest-to-bar pull-up | Review | Sternum Pull up (Gironda) | `EE2938D1` | Gironda variation uses a different body angle. |
| Archer pull-up | Original | — | — | — |
| Muscle-up | Match | Muscle Up | `9F9C164B` | — |
| One-arm chin-up | Original | — | — | — |
| L-sit pull-up | Original | — | — | — |
| Pullover | Original | — | — | — |
| Typewriter pull-up | Original | — | — | — |
| One-arm pull-up | Original | — | — | — |
| Strict bar muscle-up | Original | — | — | — |
| L-sit muscle-up | Original | — | — | — |

### Horizontal pull

| Skill | Decision | Hevy template | Template ID | Visual note |
| --- | --- | --- | --- | --- |
| Incline row | Review | Low Row (Suspension) | `8A2E6481` | Suspension straps instead of a high bar. |
| Inverted row | Match | Inverted Row | `425805F4` | — |
| Tuck front lever | Original | — | — | — |
| Wide row | Original | — | — | — |
| Advanced tuck lever | Original | — | — | — |
| Archer row | Original | — | — | — |
| Straddle front lever | Original | — | — | — |
| One-arm row | Original | — | — | — |
| Front lever | Match | Front Lever Hold | `0E608350` | — |
| German hang | Original | — | — | — |
| Skin the cat | Original | — | — | — |
| Tuck back lever | Original | — | — | — |
| Straddle back lever | Original | — | — | — |
| Back lever | Original | — | — | — |
| Back lever pullout | Original | — | — | — |
| Tuck lever row | Original | — | — | — |
| Ice cream maker | Original | — | — | — |
| Front lever row | Original | — | — | — |
| Lever to inverted hang | Original | — | — | — |
| 360° pull | Original | — | — | — |

### Core

| Skill | Decision | Hevy template | Template ID | Visual note |
| --- | --- | --- | --- | --- |
| Tuck hold | Original | — | — | — |
| Knee raise | Match | Hanging Knee Raise | `08590920` | — |
| Hollow hold | Review | Hollow Rock | `970ADF87` | Similar still pose from a rocking exercise. |
| Leg raise | Match | Hanging Leg Raise | `F8356514` | — |
| Tuck L-sit | Original | — | — | — |
| Toes to bar | Match | Toes to Bar | `B94E35E1` | — |
| L-sit | Match | L-Sit Hold | `6D54A050` | — |
| Windshield wiper | Original | — | — | — |
| V-sit | Original | — | — | — |
| Side plank | Match | Side Plank | `E3EDA509` | — |
| Tuck flag | Original | — | — | — |
| Straddle flag | Original | — | — | — |
| Human flag | Original | — | — | — |
| Arch body hold | Match | Superman | `218DA87C` | — |
| Hyperextension | Match | Back Extension (Hyperextension) | `4F5866F8` | — |
| Tuck dragon flag | Original | — | — | — |
| Dragon flag | Match | Dragon Flag | `AFC29472` | — |
| Dragon press | Original | — | — | — |
| Pallof press | Match | Cable Core Pallof Press | `CC55119B` | — |
| Kneeling ab wheel | Match | Ab Wheel | `99D5F10E` | — |
| Standing ab wheel | Original | — | — | — |
| One-arm ab wheel | Original | — | — | — |
| Manna | Original | — | — | — |
| One-arm plank | Original | — | — | — |

### Vertical push

| Skill | Decision | Hevy template | Template ID | Visual note |
| --- | --- | --- | --- | --- |
| High plank | Review | Plank | `C6C9B8A0` | Reject. The image shows forearm support. |
| Pike hold | Original | — | — | — |
| Support hold | Original | — | — | — |
| Pike push-up | Match | Pike Pushup | `0EFE8162` | — |
| Parallel bar dip | Match | Triceps Dip | `28BB4A95` | — |
| Wall handstand | Original | — | — | — |
| Straight bar dip | Original | — | — | — |
| Handstand | Match | Handstand Hold | `BE3615CF` | — |
| Ring dip | Match | Ring Dips | `51A0EDAA` | — |
| Ring support hold | Original | — | — | — |
| L-sit dip | Original | — | — | — |
| Rings turned out dip | Original | — | — | — |
| Bulgarian dip | Original | — | — | — |
| Wall headstand | Original | — | — | — |
| Wall handstand push-up | Original | — | — | — |
| Handstand push-up | Match | Handstand Push Up | `90B04F96` | — |
| One-arm handstand | Original | — | — | — |
| Ring shoulder stand | Original | — | — | — |
| Ring handstand | Original | — | — | — |
| Ring handstand push-up | Original | — | — | — |

### Horizontal push

| Skill | Decision | Hevy template | Template ID | Visual note |
| --- | --- | --- | --- | --- |
| Incline push-up | Match | Incline Push Ups | `39C99849` | — |
| Push-up | Match | Push Up | `392887AA` | — |
| Frog stand | Original | — | — | — |
| Diamond push-up | Match | Diamond Push Up | `6575F52D` | — |
| Crow pose | Original | — | — | — |
| Archer push-up | Original | — | — | — |
| Tuck planche | Original | — | — | — |
| One-arm push-up | Match | One Arm Push Up | `B140095E` | — |
| Planche | Original | — | — | — |
| Ring push-up | Match | Ring Push Up | `AEA56BDC` | — |
| Ring archer push-up | Original | — | — | — |
| One-arm ring push-up | Original | — | — | — |
| Pseudo planche push-up | Original | — | — | — |
| Rings turned out push-up | Original | — | — | — |
| Maltese push-up | Original | — | — | — |
| Elbow lever | Original | — | — | — |
| Straddle planche | Original | — | — | — |
| Tuck planche push-up | Original | — | — | — |
| Planche push-up | Original | — | — | — |
| Ring planche | Original | — | — | — |
| Maltese | Original | — | — | — |
| Ring planche push-up | Original | — | — | — |

### Legs

| Skill | Decision | Hevy template | Template ID | Visual note |
| --- | --- | --- | --- | --- |
| Bodyweight squat | Match | Squat (Bodyweight) | `9694DA61` | — |
| Split squat | Review | Split Squat (Dumbbell) | `20C1A3CB` | Dumbbells are visible. |
| Glute bridge | Match | Glute Bridge | `CDA23948` | — |
| Bulgarian split squat | Review | Bulgarian Split Squat (Dumbbell) | `B5D3A742` | Dumbbells are visible. |
| Single-leg bridge | Match | Single Leg Glute Bridge | `CBC0D834` | — |
| Assisted pistol squat | Match | Assisted Pistol Squats | `5BFF35BA` | — |
| Nordic negative | Original | — | — | — |
| Pistol squat | Match | Pistol Squat | `3FF6A22E` | — |
| Nordic curl | Match | Nordic Hamstrings Curls | `108D7A14` | — |
| Step-up | Match | Step Up | `128A2381` | — |
| Cossack squat | Review | Lateral Squat | `D731CCA8` | No clear extended leg in this frame. |
| Shrimp squat | Original | — | — | — |
| Elevated shrimp squat | Original | — | — | — |
| Weighted pistol squat | Original | — | — | — |
| Single-leg deadlift | Review | Single Leg Romanian Deadlift (Dumbbell) | `937292AB` | Dumbbell is visible. |
| Natural leg press | Original | — | — | — |
| One-leg Nordic curl | Original | — | — | — |
| Reverse plank | Match | Reverse Plank | `99B49684` | — |
| Table bridge | Original | — | — | — |
| Bridge | Original | — | — | — |
| One-leg bridge | Original | — | — | — |

## Shared poses

The browser uses these existing thumbnails as visual approximations when the target has no direct match. A still may show only one phase of the movement. The table below does not change the original audit, API template IDs, history or completion rules. Other empty slots use a neutral dumbbell.

| Thumbnail | Also shown for |
| --- | --- |
| Pull-up | Chest-to-bar pull-up |
| Muscle-up | Strict bar muscle-up |
| Inverted row | Wide row |
| Front lever | Ice cream maker, Front lever row, Lever to inverted hang |
| Pike push-up | Pike hold |
| Parallel bar dip | Support hold |
| Handstand | Wall handstand |
| Ring dip | Ring support hold, Rings turned out dip |
| Handstand push-up | Wall handstand push-up |
| Ring push-up | Rings turned out push-up |
| Nordic curl | Nordic negative |
| Pistol squat | Weighted pistol squat |
