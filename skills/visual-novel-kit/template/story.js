window.VN_STORY = String.raw`
// 書きはじめ用のひな形(約 1 分)。game/story.js に写して書き換える / Starter template: copy over game/story.js
@title 屋上の忘れ傘 | The Umbrella on the Roof
@langs ja en
@id my-first-novel
@theme night
@titlescreen bg=roof char=aoi face=smile pos=72 bgm=warm

@char aoi 葵 | Aoi  color=#8a3f74 look="type=f hair=long hairColor=#6b4a7a eyeColor=#4f9d8c outfit=cardigan color=#8d6fa8 accent=#e8973a glasses=1"

@bg roof draw="sky time=dusk" alt="夕焼けの空 | A sunset sky"
@bg cafe draw="room time=night" alt="夜の部屋 | A room at night"

@var trust 0

@ending together ふたりの傘 | One Umbrella  hint="傘を差し出す | Offer the umbrella"
@ending alone ひとりの雨 | Rain for One  hint="黙って見送る | Say nothing"

== start
@bg roof black
@amb rain
@weather rain
会社の屋上に、傘が一本、忘れられていた。
| Someone had left an umbrella on the office roof.
@show aoi surprise center
aoi(同僚|Coworker): あ。……それ、わたしのです。
| Oh. …That's mine.
aoi[smile]: {葵|あおい}です。三階の。
| I'm Aoi. Third floor.
* 傘を差し出す -> next ; trust += 1
| Offer her the umbrella
* 黙って見送る -> next
| Say nothing
@if trust >= 1 -> together

@hide aoi
@bg cafe
その夜、窓の外で、雨はまだ続いていた。
| That night, the rain was still falling outside.
@ending alone

== together
@bgm warm
aoi[laugh]: 半分、入っていきますか?
| Want to share it?
@ending together
`;
