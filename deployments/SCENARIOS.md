# Scenarios played on Stellar testnet

Test accounts and test money only. Replay with `node --experimental-strip-types scripts/scenarios.ts`.
Each scenario runs in its own private circle. Balances are what each party holds in the core contract at the end; test delays are minutes.

**51 of 51 scenarios passed**, 2026-12-18.

Contract code (wasm hash): core `ce102a1a2a2e1b223aea997a6334e27b5a8c1d411dc37c821d6e2df0ab383aaf`, commerce `81088b49cda93b0e9de21222c1c9f8ab05175a07be9bca1ec7f4194102d9af5e`.

A call refused at simulation leaves no transaction. A call missing a required signature is sent anyway: it is recorded as a failed transaction.

## F1 — Normal path

The owner locks 1000, the artisan declares the work done, the site foreman validates.

- Expected: artisan credited 1000 and gets the 100 bond back
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDRJS57JMUEWXVP5UB2UZUN2ZCXFH6ZTAOW54REDB2WGHAGZSIY4VAPT), [token](https://stellar.expert/explorer/testnet/contract/CDGAKPENC3MSQLB7IL3AOJM3YXKRYYRBQCGCCUK3B7ZMEAX5MRODZYT7), [commerce](https://stellar.expert/explorer/testnet/contract/CDCADOPNW6TCWHE26CN6NEYA2IEFOBDI7DG2DDJNLWKVQ7YCNIL6WKGY)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [b42349191bc0…](https://stellar.expert/explorer/testnet/tx/b42349191bc059cafa86b0e497e5c69b1521c8e0587018dbb8221d2b0efee123) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [a17c950a03b4…](https://stellar.expert/explorer/testnet/tx/a17c950a03b44d47d02eeb3e3231740b3b2df3a6c885fb9bf31085699aa03fb0) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [c0a69a7f1576…](https://stellar.expert/explorer/testnet/tx/c0a69a7f157610a3149a907bd6af87a961db9ba5ae48159e94ef35032b1e45c9) | owner 0, artisan 0 | 1100 |
| Foreman validates | [976e8eef2867…](https://stellar.expert/explorer/testnet/tx/976e8eef286768c2843b7ee1976bc42da72f38ca8a6ea3936771d1f8df4e2507) | owner 0, artisan 1100 | 0 |

## F2 — Owner validates alone, no site foreman

Without a foreman the owner accepts the work and pays it himself.

- Expected: artisan credited 1000 and gets the 100 bond back
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBDIKTBIXY65T5NBTSUBEJOY5K6FKLFMOMIOE56FMZ76KLMQOBMNMYZU), [token](https://stellar.expert/explorer/testnet/contract/CCJ7ZZA5K6C4UUPUYL6BQKLQ7UIVXZY2KJVNGZHTGKQX66RUAMNQBAGR), [commerce](https://stellar.expert/explorer/testnet/contract/CDD37VTH23R2KPWVTHIPD62QSA5436QM7GL7TT7L2L5JOJ36TCGIYGKW)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [d0f0cc6bfb13…](https://stellar.expert/explorer/testnet/tx/d0f0cc6bfb1362d911933c867684a6cd81b24d6a3456c667175906546bf5ca6d) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [db989d15cc7b…](https://stellar.expert/explorer/testnet/tx/db989d15cc7be6803b1b66e76b79ed3f8ee8b06a301a2b289aa7c7437f8a9bc2) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [761165e94f90…](https://stellar.expert/explorer/testnet/tx/761165e94f900251b5105ffc53088c18a010ec1641cd63f40ca5435b6fb24f73) | owner 0, artisan 0 | 1100 |
| Owner accepts and pays | [95d657fab1da…](https://stellar.expert/explorer/testnet/tx/95d657fab1da5d768a83e2dd9a7d5f7f3812e6ab0bbcb0a4e11367809fb9b5b0) | owner 0, artisan 1100 | 0 |

## F3 — Deadline passes with nothing done, the keeper bot calls execute

Nothing is declared. A bot with no power over amounts triggers the refund.

- Expected: owner gets 1000 plus the 100 bond
- Obtained: balances: owner 1100, artisan 0
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD2H6UEUUH6CXIGBSZJ2QV4YZWTYOPFWEGLUTBGLID2XY5HJ724V6GWH), [token](https://stellar.expert/explorer/testnet/contract/CD7CBT25BKPYOE6R6AVCNCW32QB6SQLX2CDCLDCYDLHKP6ZXW4B4I7OG), [commerce](https://stellar.expert/explorer/testnet/contract/CA6T47OARI2WRQ3EKVUKLOA3DDJTDYL7IRNZMOEGNFH2NFY6C3G34VZC)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [fc7acf86c85a…](https://stellar.expert/explorer/testnet/tx/fc7acf86c85ac44aa5c65ac4a782dcd4e27cd2c6bcd17ef092a13b865a9c5aa9) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [75791fdab8c1…](https://stellar.expert/explorer/testnet/tx/75791fdab8c14c5b1b96f9c37dbd27eab40728942f852bf32bde81fd65313e0f) | owner 0, artisan 0 | 1100 |
| Keeper bot calls execute (deadline missed) | [26ba54008f93…](https://stellar.expert/explorer/testnet/tx/26ba54008f93b57f85f5979ff1cc21e74f9322ccfd61bec7c3873606de44c014) | owner 1100, artisan 0 | 0 |

## F4 — Manual refund while the bot is stopped

No bot: the owner calls execute himself once the deadline has passed.

- Expected: owner gets 1000 plus the 100 bond
- Obtained: balances: owner 1100, artisan 0
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAAFJLVLFNUTP5ALMOFCEESBILFK63IJFTQA3FCABBOZVNL4QH4VT554), [token](https://stellar.expert/explorer/testnet/contract/CA3ODNZOGZL2ARDY36L3XZ3BT5EN32GPL7RVA6GCM3MPTOBZVYL2ZYUZ), [commerce](https://stellar.expert/explorer/testnet/contract/CAALHJTGD7CPIDNAWDJQQYXVMEE5C5O7B4HZ5IZ6I3CY23RAXHDTCFAL)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [5f77046b0b53…](https://stellar.expert/explorer/testnet/tx/5f77046b0b534996d2c465514104488037340cebfd2305d815c24db9f1b84976) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [8eab25cc385b…](https://stellar.expert/explorer/testnet/tx/8eab25cc385b99a9898be7d7f4e5e8c007d1d398f4885f49ebc5e5905b01f54e) | owner 0, artisan 0 | 1100 |
| Owner calls execute himself | [3dc51a225bde…](https://stellar.expert/explorer/testnet/tx/3dc51a225bde92fb3a5600d45abbbb4d747d8227b6aebd88064097280ad328eb) | owner 1100, artisan 0 | 0 |

## F5 — Deadline extension

The owner extends the deadline: execute is refused at the old date and no penalty applies.

- Expected: old deadline has no effect; artisan paid 1000 without penalty
- Obtained: balances: owner 0, artisan 1100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD2JEGNJM67VU5VXEDGOMXEUSBAPGFTIEWHQNEO6DG5GE2TYYGOMZ4JF), [token](https://stellar.expert/explorer/testnet/contract/CBJYH66SG7QJDKSLI44IAU5XVRZ3QKFOE5LO5PNHWPE47IEH4JOUQ3IR), [commerce](https://stellar.expert/explorer/testnet/contract/CDNXBZBWFZNZW2CZFGDJRFJTC6DQKCWE7K4KB7TR465E5SN3HKIFXLMG)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [214817b959f7…](https://stellar.expert/explorer/testnet/tx/214817b959f79fea940f405af21dbdba81cb1411fadb5d2da343c2cf6f121f07) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [081a0b56a4c5…](https://stellar.expert/explorer/testnet/tx/081a0b56a4c5f3916caa597b79d90ea54777fa3bd85ddaedb9e1652768d3dfa2) | owner 0, artisan 0 | 1100 |
| Owner extends the deadline | [2d560a138af5…](https://stellar.expert/explorer/testnet/tx/2d560a138af5d1309afe36154858b57cb7cf4f79575c81059e8c59d9c92a29fc) | owner 0, artisan 0 | 1100 |
| Refused: Execute at the old deadline — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [43afc991cf0b…](https://stellar.expert/explorer/testnet/tx/43afc991cf0bba8e41ef054813bbe1f8e3e71eb963ceb35e39456ede6df961f7) | owner 0, artisan 0 | 1100 |
| Foreman validates | [7a91f7e89677…](https://stellar.expert/explorer/testnet/tx/7a91f7e896773fe38de7880b0a39abc2dc3b8896c23c1b97cb39d72e9f2ae376) | owner 0, artisan 1100 | 0 |

## F6 — Late delivery, two penalty periods

5 % per period: declared during the second late period, the artisan loses 10 %.

- Expected: artisan credited 900, owner 100 (plus the bond back to the artisan)
- Obtained: balances: owner 100, artisan 1000
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCMORL2FOXVNHE27SL6WQZFMXXNIJCSRNYXLLFJNPO7BF5QSVDEAL6RR), [token](https://stellar.expert/explorer/testnet/contract/CAFCARBSMHOBWCF37M26ZX6D5T7IKHI3SAV3XKSROBL4IUK4S3IRJKGM), [commerce](https://stellar.expert/explorer/testnet/contract/CCZH3XRAUDHLEUMBNOVWL5IM4GIAFU4IV7N7TSRVTECIBU3S6AML7XDC)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [5b04a2f112e9…](https://stellar.expert/explorer/testnet/tx/5b04a2f112e99402745e94e9e20edc32f3bf2fad998525399f604ac3589f01db) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [5e34a69653a7…](https://stellar.expert/explorer/testnet/tx/5e34a69653a7ecc5c65cf9cff717fc2db7ae31ec00325286a41ab85c7f66dfe9) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [192855bf2f39…](https://stellar.expert/explorer/testnet/tx/192855bf2f3984dfe01f7bafc51e00a9aa94bd1d4c38b4fa9ae873f8590dc7e6) | owner 0, artisan 0 | 1100 |
| Foreman validates the net amount | [94daa6a490ce…](https://stellar.expert/explorer/testnet/tx/94daa6a490ce601aa83d07fd79876742da8b26ad09d75e39911cf11fccaa0595) | owner 100, artisan 1000 | 0 |

## F7 — Split payment with a supplier

The order gives 40 % to a supplier, who signs it too.

- Expected: artisan 600, supplier 400 (bond back to the artisan)
- Obtained: balances: owner 0, artisan 700, second 400
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCIZ2W7T6FZEOWLT6YMKFOBEET5ZL3OISUPPEDHUZIHRHKT3QV4WOP6N), [token](https://stellar.expert/explorer/testnet/contract/CBHGKXC5M46JLWGSNIQ4IUQWPRKZM6I4AZF43S4ITQZ6QPCO5S3ZJOQM), [commerce](https://stellar.expert/explorer/testnet/contract/CCA2SI456ZM2DVJBZVEZRPFT5X342Z7UV5MUUGTBF3XD4Q6IRBIXLLK3)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [d90b5470cba6…](https://stellar.expert/explorer/testnet/tx/d90b5470cba6055677d1c9523153345cc3c0e2d48124f97e8bd05b85a7d1c82e) | owner 0, artisan 0, second 0 | 100 |
| Order: owner signs, 1000 locked | [4667c202e56e…](https://stellar.expert/explorer/testnet/tx/4667c202e56e6693a89c8d6d5b3fcfcc04754c15dea154b158dd4fe3e2e42021) | owner 0, artisan 0, second 0 | 1100 |
| Order: artisan declares the work done | [0ec7479ec6f2…](https://stellar.expert/explorer/testnet/tx/0ec7479ec6f25a021dc0a909c4c7ad36e468b1ae9e4aed19b8c8af38ccd106c4) | owner 0, artisan 0, second 0 | 1100 |
| Foreman validates | [72ad86fd77b8…](https://stellar.expert/explorer/testnet/tx/72ad86fd77b84b73896725c6c13dece563ea34e47ab3f8f968abe2138e56eb37) | owner 0, artisan 700, second 400 | 0 |

## F8 — Warranty retention

5 % is kept for a two-minute warranty, then anyone can release it.

- Expected: 950 paid at validation, 50 at the end of the warranty (bond back to the artisan)
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CB2JXES3J7LXAZZ67HE2BPXKM7MX5WGBE4Y54FSLMK375VB4PALNHWG5), [token](https://stellar.expert/explorer/testnet/contract/CDHQM7CGMCBXXISOSZEIG3O6WEZFVD52MELELJHALH7GDB3J5IQ6ZXPG), [commerce](https://stellar.expert/explorer/testnet/contract/CBZSICMXBSQ2PCA2KWGBGV5X2H5CMZ2GPSHBGIMPTCOISDZT6QFADWTG)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [754e37f065f2…](https://stellar.expert/explorer/testnet/tx/754e37f065f2ff02ff152fbc487931a08b94f0aa8048182c1cbd959d5c29f9b5) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [954a1c71a133…](https://stellar.expert/explorer/testnet/tx/954a1c71a13314f844e45003f573ce2835e0b357e29f5d7ebd5f7976898e960a) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [204d11107945…](https://stellar.expert/explorer/testnet/tx/204d111079451c36e5d43ea11b580c0835ea14ffe02aa4fdbd1104a3d7015a6b) | owner 0, artisan 0 | 1100 |
| Foreman validates | [407e57aa4b52…](https://stellar.expert/explorer/testnet/tx/407e57aa4b52f89dad0784869c9984d542204161cf01b91c49fa9f74fc2d9512) | owner 0, artisan 1050 | 50 |
| Third party releases the retention | [b4627bd5e168…](https://stellar.expert/explorer/testnet/tx/b4627bd5e16878774bbe020e93ca09f140200fc1bd5f849ac9db7fe3d28b74cc) | owner 0, artisan 1100 | 0 |

## F9 — Swimming pool in five stages, one artisan defaults and is replaced

One order per stage. Stage 3 is never declared: refunded, then given to another artisan.

- Expected: four stages paid, one refunded then redone by another artisan
- Obtained: balances: owner 1100, artisan 4400, second 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAHXIWYJJDW34CABB7FHTN2NLROTF4ROWWWKM7FJLFPYCFA5BFNT65UN), [token](https://stellar.expert/explorer/testnet/contract/CCUHHTONHF6ITZP4EINF3MZSXTO7FRR6TUVF5RNRDDG4H3P5CAE42LS2), [commerce](https://stellar.expert/explorer/testnet/contract/CD72MHKG73XSRLT7XTKMHOZCZSUSFHWPJTM4AHXX26COF3BOUEDXPIGG)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Stage 1: artisan proposes 1000, bond 100 | [f7dddacdb6a2…](https://stellar.expert/explorer/testnet/tx/f7dddacdb6a222edfba4c2a02713f9f2bcecb3ce0d177a07cbb59744a2a6286d) | owner 0, artisan 0, second 0 | 100 |
| Stage 1: owner signs, 1000 locked | [79483db1fa92…](https://stellar.expert/explorer/testnet/tx/79483db1fa92497b01adb0d6085726ee3bc54322a8813b9e14c18ea9fe2e8a09) | owner 0, artisan 0, second 0 | 1100 |
| Stage 2: artisan proposes 1000, bond 100 | [3d4a6bbfb674…](https://stellar.expert/explorer/testnet/tx/3d4a6bbfb674adf76b32cb6288638d238346001693fada69c0a001c6b8d37c2a) | owner 0, artisan 0, second 0 | 1200 |
| Stage 2: owner signs, 1000 locked | [b9ece5b26a27…](https://stellar.expert/explorer/testnet/tx/b9ece5b26a277bf5f23e2364fd6a4c424bcdc20052be617db8102c53da2d11ca) | owner 0, artisan 0, second 0 | 2200 |
| Stage 3: artisan proposes 1000, bond 100 | [8a8718eab29e…](https://stellar.expert/explorer/testnet/tx/8a8718eab29e53f373b6272df9c6c4066c5847793094816c01b9ef2763eebb9b) | owner 0, artisan 0, second 0 | 2300 |
| Stage 3: owner signs, 1000 locked | [1efba30ddb5b…](https://stellar.expert/explorer/testnet/tx/1efba30ddb5bc9abf5f3de21ded33b5dad325dda64cd59f26206b4be44a474e2) | owner 0, artisan 0, second 0 | 3300 |
| Stage 4: artisan proposes 1000, bond 100 | [dfd35c4db91c…](https://stellar.expert/explorer/testnet/tx/dfd35c4db91c8ad9e74d735694a2b3d801863d27314cc0764da1bf41256f454a) | owner 0, artisan 0, second 0 | 3400 |
| Stage 4: owner signs, 1000 locked | [ac00d1d58080…](https://stellar.expert/explorer/testnet/tx/ac00d1d580807b4ebc1a36e604ac78cf391635be73bb789ca3bb90a410effacf) | owner 0, artisan 0, second 0 | 4400 |
| Stage 5: artisan proposes 1000, bond 100 | [a0c7aca2d53f…](https://stellar.expert/explorer/testnet/tx/a0c7aca2d53fd8324e5c23bd3b59e2a8f66d233f7d87ce86e1e7686540a39740) | owner 0, artisan 0, second 0 | 4500 |
| Stage 5: owner signs, 1000 locked | [262ea498667a…](https://stellar.expert/explorer/testnet/tx/262ea498667a128a3419705e0651df60cd96dc70089444efdb909f23d4b38581) | owner 0, artisan 0, second 0 | 5500 |
| Stage 1: artisan declares the work done | [da66ce5b5e22…](https://stellar.expert/explorer/testnet/tx/da66ce5b5e2282668b0ff602923e5e453fa4e08afb4a4ff1cb810399e8c36902) | owner 0, artisan 0, second 0 | 5500 |
| Stage 1: foreman validates | [b21383b064f9…](https://stellar.expert/explorer/testnet/tx/b21383b064f967e9bc2fd0775ac291f2b96ff979c4fa7d4374c76c978dbb0580) | owner 0, artisan 1100, second 0 | 4400 |
| Stage 2: artisan declares the work done | [30a734ab79ee…](https://stellar.expert/explorer/testnet/tx/30a734ab79eef953347b3902bb6864494379bf880c2dafc311f4364a57121a16) | owner 0, artisan 1100, second 0 | 4400 |
| Stage 2: foreman validates | [8d42d9df7ce2…](https://stellar.expert/explorer/testnet/tx/8d42d9df7ce26601946af73405ed2f1ba2dfe45b062f50f4cf2a81c9f2e1419d) | owner 0, artisan 2200, second 0 | 3300 |
| Stage 4: artisan declares the work done | [eda7be86986a…](https://stellar.expert/explorer/testnet/tx/eda7be86986ae5f843c2ff720ee67c5bd6d19422b3e3a4fd082359f5f9b78300) | owner 0, artisan 2200, second 0 | 3300 |
| Stage 4: foreman validates | [099292cf952d…](https://stellar.expert/explorer/testnet/tx/099292cf952d3baa58bc455560e013a8bb8bf1631b4e24ae314347b520ceb416) | owner 0, artisan 3300, second 0 | 2200 |
| Stage 5: artisan declares the work done | [c16e6a797ed0…](https://stellar.expert/explorer/testnet/tx/c16e6a797ed0c38de8ca6188595c5e88c61ea39609d5495a8e3dddbdd265e194) | owner 0, artisan 3300, second 0 | 2200 |
| Stage 5: foreman validates | [f2868b9bf08a…](https://stellar.expert/explorer/testnet/tx/f2868b9bf08a3139c3aa862983ab3fd350b206acc936cf97331a261fcf5e46a0) | owner 0, artisan 4400, second 0 | 1100 |
| Stage 3: refunded to the owner with the bond | [454f12e9e89b…](https://stellar.expert/explorer/testnet/tx/454f12e9e89bb0474fd119579af014461b11eff0cd3d75cbcedc5c7e68310281) | owner 1100, artisan 4400, second 0 | 0 |
| Stage 3 again: artisan proposes 1000, bond 100 | [56d9f933e99a…](https://stellar.expert/explorer/testnet/tx/56d9f933e99af77951135c1f20b5a488749cf1d44607a37530a8da325c7132ac) | owner 1100, artisan 4400, second 0 | 100 |
| Stage 3 again: owner signs, 1000 locked | [2f8d3e371711…](https://stellar.expert/explorer/testnet/tx/2f8d3e3717116af08df9e30acf764ac639cb4d8e322f44bd5ad7035232a72ade) | owner 1100, artisan 4400, second 0 | 1100 |
| Stage 3 again: artisan declares the work done | [07bcd1c73628…](https://stellar.expert/explorer/testnet/tx/07bcd1c73628f9862087a057b35e8c3728502f7c88a20eb021acc642177c8354) | owner 1100, artisan 4400, second 0 | 1100 |
| Stage 3 again: foreman validates | [78015669a89c…](https://stellar.expert/explorer/testnet/tx/78015669a89c1f57f274c8abdce1b566ef393eb8ab40eb7e7c4b2a5d0b7193ad) | owner 1100, artisan 4400, second 1100 | 0 |

## F10 — Three-party signed plan with late penalties per stage

Owner, artisan and foreman sign three stages at once; each stage gets its own penalty.

- Expected: stages paid 1000, 950 and 900; owner gets 150 of penalties (bonds back to the artisan)
- Obtained: balances: owner 150, artisan 3150
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CA37UQ6AJROCE2FS54CG4USEZAHGKK24PF6KBQOSH4LFKN3INWC2M7G6), [token](https://stellar.expert/explorer/testnet/contract/CCN7MTF6XO2WHBJSVRMCSGIUT332D6KZW5XQPDVP33IS7KP2LE4T4SUT), [commerce](https://stellar.expert/explorer/testnet/contract/CAYWQFNLE3CAPMAWXIHKUNJKBTLJGRJFEHHLLNCSCL23XOUY74VJPCE3)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner, artisan and foreman sign the plan: 3000 locked | [fcb1ce0ec37e…](https://stellar.expert/explorer/testnet/tx/fcb1ce0ec37ea507ded90dd598de7efab51cd7903e065c4b7bf5a92cb6612774) | owner 0, artisan 0 | 3300 |
| Stage 1: artisan declares the work done | [b8184f075b76…](https://stellar.expert/explorer/testnet/tx/b8184f075b76c6f6ebe3e39671a7c79f10e9eaba56e4fa8e00bc31fbf447090e) | owner 0, artisan 0 | 3300 |
| Stage 1: on time, 1000 | [37070eb6f54a…](https://stellar.expert/explorer/testnet/tx/37070eb6f54a1e0fa01086146cfb3fc015c0af1881a083673df639d08cf6f336) | owner 0, artisan 1100 | 2200 |
| Stage 2: artisan declares the work done | [55f4174bbc5f…](https://stellar.expert/explorer/testnet/tx/55f4174bbc5f95e494428c9109ba43a991db2c359c48f54ad5a4959427f1ec22) | owner 0, artisan 1100 | 2200 |
| Stage 2: one period late, 950 | [280bd76f14b2…](https://stellar.expert/explorer/testnet/tx/280bd76f14b265324ede4a8e47e48a38cfcf05e48382e2cc06712ba18b2d30aa) | owner 50, artisan 2150 | 1100 |
| Stage 3: artisan declares the work done | [cd558d7eea88…](https://stellar.expert/explorer/testnet/tx/cd558d7eea885074370b07f03410b5289095fd1c9ff0ad0099ed62740d8b715e) | owner 50, artisan 2150 | 1100 |
| Stage 3: two periods late, 900 | [b429e1db2d45…](https://stellar.expert/explorer/testnet/tx/b429e1db2d459a5a0228da675956f180a144e944095003f42db6ada8f032d613) | owner 150, artisan 3150 | 0 |

## F11 — Advance payment

30 % leaves at signature, the rest at validation.

- Expected: artisan 300 at signature then 700 at validation
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CA3G4NXUCMMJVMHZXFMUJB3GGFRRWQ4YXGIN4Y6TOHGYZLVSSNH65N5E), [token](https://stellar.expert/explorer/testnet/contract/CBYHD6DMMRCNGJEPSMQBVZPAP4FWOSPIVE5IBCMAAVMH7EFRDTBIQ3SN), [commerce](https://stellar.expert/explorer/testnet/contract/CBZ4ECAYLCRDBPWM4RYCNF6Z2AR4W2KMZEAGTKFAMK2H7S4DZE7B722F)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [397ccb2fa9c1…](https://stellar.expert/explorer/testnet/tx/397ccb2fa9c1bb75e29bedaec28cac61df50b44944a7bead355246e62b535753) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [40045f0f4efc…](https://stellar.expert/explorer/testnet/tx/40045f0f4efc82cd10801ea4585a158f33e4dd5c9df6676f1fd44709b95386eb) | owner 0, artisan 300 | 800 |
| Order: artisan declares the work done | [eb6c4cc1edbe…](https://stellar.expert/explorer/testnet/tx/eb6c4cc1edbe0681ea6dfbf1389e6f812ff8030e43739dce397cd2150f6fa9cf) | owner 0, artisan 300 | 800 |
| Foreman validates | [44a3d71e4270…](https://stellar.expert/explorer/testnet/tx/44a3d71e42705de95236a8e5386740545a819e129c6fbf9b52244002bb7ca6fa) | owner 0, artisan 1100 | 0 |

## F12 — Validation with reservations, then lifted

The foreman validates 90 %; the rest of the money and of the bond stays locked until he lifts them.

- Expected: 900 paid first, then 100 (bond returned pro rata: 90 then 10)
- Obtained: balances: owner 0, artisan 1100
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDUZYHWBV64WIWZ3H6TOBRYVEWZEYXH3SMUXBJE5DLELG3OZD565M5RJ), [token](https://stellar.expert/explorer/testnet/contract/CCARYKCEF744UUCEMIMDCDX77ECCW6JC54TQ6W2ZYMTDMNNAQWZZPZOI), [commerce](https://stellar.expert/explorer/testnet/contract/CANXPWIPPKHMIBOFNJPLO6ON7XMGQVMKVFF3FHSHEGI3ATK3XHM6UD2R)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [a7ec11d0e4e7…](https://stellar.expert/explorer/testnet/tx/a7ec11d0e4e722e37ecec534f126c42a62b38c2a9434440c160897cd687959b0) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [1909352f6bb7…](https://stellar.expert/explorer/testnet/tx/1909352f6bb72cb578fff826ade8c591f3649d999464b2aad102aad0dd4a2476) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [7f2a537f19c9…](https://stellar.expert/explorer/testnet/tx/7f2a537f19c90127c4b01351d2509a50c55452fd14e99636ac6aee445720fb67) | owner 0, artisan 0 | 1100 |
| Foreman validates 90 % with reservations | [d97a0076d795…](https://stellar.expert/explorer/testnet/tx/d97a0076d79522cb2b48a562364ccfa3da6d47275a2cb2238204ba7f43e44850) | owner 0, artisan 990 | 110 |
| Foreman lifts the reservations | [a24af71bc265…](https://stellar.expert/explorer/testnet/tx/a24af71bc2651e6c1cc8764c3222bb21e62505f8d07e6da174a227612e7d20fb) | owner 0, artisan 1100 | 0 |

## F13 — Site foreman replaced by owner and artisan together

Both sign the new foreman; the former one can no longer validate.

- Expected: artisan paid; the former foreman is refused
- Obtained: balances: owner 0, artisan 1100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDAHRRXDCE5S2VHRO2ZD2D3U34SIHDKHFZSMNFJT45CDHZX4J6VXQECQ), [token](https://stellar.expert/explorer/testnet/contract/CBHHNIQKRHBCRO2N6IBOTJ5HYTR6CORIL3RFL3TB2XZKBK7VIPJYUNMB), [commerce](https://stellar.expert/explorer/testnet/contract/CCL7KV7C7FX2NPL3FLXWPGSWSQCFQFQBNHVFGDQJVOPQ5C6MJUVOTAVI)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [48d4b406c201…](https://stellar.expert/explorer/testnet/tx/48d4b406c2014b9bdb7d12a525f8f3531324b5a5991650a6fbecf9bf62944094) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [b9481894d492…](https://stellar.expert/explorer/testnet/tx/b9481894d492c98608c22308c15c8608eb0bce7a5f40f68290ba93309f559375) | owner 0, artisan 0 | 1100 |
| Owner and artisan sign the new foreman | [4c98afe648b9…](https://stellar.expert/explorer/testnet/tx/4c98afe648b97a96b10bc95560723bf63eded1f8402ab3b0121c118996421c1a) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [0c70ae20115a…](https://stellar.expert/explorer/testnet/tx/0c70ae20115a3756f7e56b5bd7b43c3aa66054d3e6c16ba05b7a9d102606e9ac) | owner 0, artisan 0 | 1100 |
| Refused: Former foreman tries to validate — A required party did not sign, so the contract moves nobody's money. | [2eb85aded567…](https://stellar.expert/explorer/testnet/tx/2eb85aded5675194c4e2caa76080179139b376ef8d52a65c7c770d2275728d09) | owner 0, artisan 0 | 1100 |
| New foreman validates | [3a129eeda6ce…](https://stellar.expert/explorer/testnet/tx/3a129eeda6ce49261d3e8c6604dc3fae57d3c18bd11e3ddb930d7f66e5b5b113) | owner 0, artisan 1100 | 0 |

## F14 — Very late signed plan, penalty at its cap

A signed plan of three stages, all declared after every penalty period (20-second periods so the run stays short): each penalty stops at 50 %.

- Expected: on each stage the owner gets the 50 % cap (500) and the artisan the rest (500); 1,500 each in total, bonds back to the artisan
- Obtained: balances: owner 1500, artisan 1800
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBC3G22BNX42IJCYGZ5NKPDVHZTTANH55H6YGF44ZHWVMU3VSJWIG2V6), [token](https://stellar.expert/explorer/testnet/contract/CDP6MP7ITYAT5N33F4RCNTYJRLO4TG6OVY5U657VINCNXVTD5ZXIPBVK), [commerce](https://stellar.expert/explorer/testnet/contract/CDHWDMQHD72XXBY4QQSDHDGDQB3VH6XNQCY2GXFRW37UCUPA57PWPC4B)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner, artisan and foreman sign the plan: 3000 locked | [09499fc9989f…](https://stellar.expert/explorer/testnet/tx/09499fc9989f50104fe5e82681e2a293cd6a44c4fbdb6f725e3836f9db46c5d9) | owner 0, artisan 0 | 3300 |
| Stage 1: declared after every penalty period | [ab4570f3bfbd…](https://stellar.expert/explorer/testnet/tx/ab4570f3bfbdffdd1e3ca64bb76f515971db149be3e21df10337365fa52b43cc) | owner 0, artisan 0 | 3300 |
| Stage 1: foreman validates the net amount, 500 | [4a700d32f1c7…](https://stellar.expert/explorer/testnet/tx/4a700d32f1c7df437112d8d8ba64e331e29ed2ebe3d7b6ab7a2ffbdc65b70d1e) | owner 500, artisan 600 | 2200 |
| Stage 2: declared after every penalty period | [b86949d31ac0…](https://stellar.expert/explorer/testnet/tx/b86949d31ac082fec1666a1973673a8c69de8fe015c512bdbce13c5cf1e40689) | owner 500, artisan 600 | 2200 |
| Stage 2: foreman validates the net amount, 500 | [08266860dadb…](https://stellar.expert/explorer/testnet/tx/08266860dadbac548d368f8aaa17af53762a9d874db715ffea3fc8f665f30b13) | owner 1000, artisan 1200 | 1100 |
| Stage 3: declared after every penalty period | [8805d25be32e…](https://stellar.expert/explorer/testnet/tx/8805d25be32eff540ed30177fdc48804ad924d2fe192beedb3444f7f55b6d2fa) | owner 1000, artisan 1200 | 1100 |
| Stage 3: foreman validates the net amount, 500 | [666d2ae37e95…](https://stellar.expert/explorer/testnet/tx/666d2ae37e954689f589991603c5b4a298c80519d2244cde576e15cb3ae79ff7) | owner 1500, artisan 1800 | 0 |

## D1 — Fake validation

Only the foreman's signature validates: anyone else is refused.

- Expected: refused, nothing moves
- Obtained: balances: owner 0, artisan 0; 1100 still held; 2 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCZGAQRBRZWJC7QKWVPH354PIHJQDYVMYN2GHA5U3IRBSOUL2YW45ZU7), [token](https://stellar.expert/explorer/testnet/contract/CDLXXZQ2ARQ7UGMUCBMIKKB2WICFHE4WKCOSWU3PXZIO4QL5GRYO5634), [commerce](https://stellar.expert/explorer/testnet/contract/CDA6KWGBJ5DOUXCEV2NQ742G2HQNQBPZE34HAD5DDJHBB3GQ6ZSZULUM)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [8499f0edef2e…](https://stellar.expert/explorer/testnet/tx/8499f0edef2e8ec06d2366ee3486ef4a425de38ec477d9f2ba6c3d2f98bfa4d1) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [4778047fecd1…](https://stellar.expert/explorer/testnet/tx/4778047fecd1e709f6572cdf84b3c1ba7a9c2462d4b33c6fbfea93b2ace6f248) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [2338396d5890…](https://stellar.expert/explorer/testnet/tx/2338396d58901e4567d3149dfcc4abe2bd3f3e515381d2fb4d815d6db35abd77) | owner 0, artisan 0 | 1100 |
| Refused: A stranger signs instead of the foreman — A required party did not sign, so the contract moves nobody's money. | [51031bcdff09…](https://stellar.expert/explorer/testnet/tx/51031bcdff09bf3b5abf4114c1d547dc0faf12276ceda2ea343e0eca11232bf6) | owner 0, artisan 0 | 1100 |
| Refused: The artisan signs instead of the foreman — A required party did not sign, so the contract moves nobody's money. | [48c9c60d1c54…](https://stellar.expert/explorer/testnet/tx/48c9c60d1c5449613253c42edd4b495d3bc8f94085187333a17f76c409714846) | owner 0, artisan 0 | 1100 |

## D2 — Fraud attempt, then the real validation

After the fake validations the real foreman validates, once.

- Expected: artisan paid exactly once
- Obtained: balances: owner 0, artisan 1100; 3 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBE6QLZMXUIOP3XPRGCLHV7RMEQK32J764SYFGOC3L3IOL7LJDL2GZAB), [token](https://stellar.expert/explorer/testnet/contract/CC437DZQDDJUJYPJEA6BISBMHTUHR2D3HWRDWXC2VL73XBNYOTRF3R6A), [commerce](https://stellar.expert/explorer/testnet/contract/CBKR3LZMT3FSQ6PDR2JAUZJ46LATGT76C4PKN5OXQO5OTUSTEZIWOYWS)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [4437e4b2c9a9…](https://stellar.expert/explorer/testnet/tx/4437e4b2c9a90a29850b91a66740d7a5fd4ff49aefab424de4a39649d8ab52be) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [b13b25e0a04c…](https://stellar.expert/explorer/testnet/tx/b13b25e0a04c035f08e4ee53159b7cbea8679f6412d5f5f49492dc0da035c5af) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [1f01a04a7934…](https://stellar.expert/explorer/testnet/tx/1f01a04a7934e7111616736f7a9289d8974b8b8c09ced60e542ff87328ec8850) | owner 0, artisan 0 | 1100 |
| Refused: A stranger signs instead of the foreman — A required party did not sign, so the contract moves nobody's money. | [631207e2c862…](https://stellar.expert/explorer/testnet/tx/631207e2c862f903ce661387e4d92d9b6bef7e4423c6f5a3a2b1b57c818985ed) | owner 0, artisan 0 | 1100 |
| Refused: The artisan signs instead of the foreman — A required party did not sign, so the contract moves nobody's money. | [b104db75c4c3…](https://stellar.expert/explorer/testnet/tx/b104db75c4c3c60af97e6d3183835ba97286cfe8e74cdb9642a87e3954c1a22d) | owner 0, artisan 0 | 1100 |
| The real foreman validates | [6747b5f18e89…](https://stellar.expert/explorer/testnet/tx/6747b5f18e89f75ebfd8ab00bf4adf6951f503dc8fdc3b28b8a44d597223e796) | owner 0, artisan 1100 | 0 |
| Refused: Validating a second time — The order or the round is not in a state that allows this action. | none | owner 0, artisan 1100 | 0 |

## D3 — Race against the final date

Two orders share a final date: one is declared just before, the other just after.

- Expected: declared too late: refused and refunded; declared just before: paid
- Obtained: balances: owner 1100, artisan 1100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBDK6ZBNCN5JP7VFQAO4QKSGEH46A6UH3WQK5C2VOHS44GEVZ3VNXY5E), [token](https://stellar.expert/explorer/testnet/contract/CAG3WZIHCZAVRH7KZE6OPT5FCCKQQSWWJSKQNMLTS5CRIQUXRHH2R3CV), [commerce](https://stellar.expert/explorer/testnet/contract/CAUTAY7L2SQDLGZUL2SH2VGLRUSQ2MAOAVYFF5ZMUOTCEMBINCFE4TQT)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order A: artisan proposes 1000, bond 100 | [e07492a22ec9…](https://stellar.expert/explorer/testnet/tx/e07492a22ec9391ad937cae2654e140f411df16976673877eb295c22351c8f89) | owner 0, artisan 0 | 100 |
| Order A: owner signs, 1000 locked | [7749067d2cc8…](https://stellar.expert/explorer/testnet/tx/7749067d2cc8c9de9e16445a208970c5e521e95c48512692f9c3b5b9b1ae3e4e) | owner 0, artisan 0 | 1100 |
| Order B: artisan proposes 1000, bond 100 | [0359d5c7be8a…](https://stellar.expert/explorer/testnet/tx/0359d5c7be8a6c6b7e9b095d96bcd14afdc133f326a75ad3bbf9272aebcca5cb) | owner 0, artisan 0 | 1200 |
| Order B: owner signs, 1000 locked | [e564638d23d0…](https://stellar.expert/explorer/testnet/tx/e564638d23d0149e46ebf0295dc9a4cf2d551e403bc9496195582f26b2dc5e9b) | owner 0, artisan 0 | 2200 |
| Order B (just in time): artisan declares the work done | [c19721afa2bf…](https://stellar.expert/explorer/testnet/tx/c19721afa2bfb2b8493141c981115950f9a3e972375af8f90cfbe6c4f96e8678) | owner 0, artisan 0 | 2200 |
| Refused: Order A declared after the final date — Too late: the deadline for this action has passed. | none | owner 0, artisan 0 | 2200 |
| Order A: refunded to the owner | [a5c77aaafb53…](https://stellar.expert/explorer/testnet/tx/a5c77aaafb53e492b002846611adeec00f92b78324a4edd4e6cc070bbfb70397) | owner 1100, artisan 0 | 1100 |
| Order B: foreman validates | [8186e42c552f…](https://stellar.expert/explorer/testnet/tx/8186e42c552f1884609c3db0d4cee1c79f19baba0e8f4f78007b8413a508f6e1) | owner 1100, artisan 1100 | 0 |

## D4 — Bot down, a third party calls execute

execute is open to anyone and always does the same thing.

- Expected: same result as with the bot: owner gets 1000 plus the bond
- Obtained: balances: owner 1100, artisan 0
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCDOXIFA64JAWXQAXFZ2ICSLIDOEHXMDWV2UMOH7DK32V2S7FR534Z6S), [token](https://stellar.expert/explorer/testnet/contract/CDBH76JKM4F7VWYRDFDHX4WSKNIFDDNEEPS7DGGCDFZVU4OE53MRIBNR), [commerce](https://stellar.expert/explorer/testnet/contract/CBIYZHLFVUUPM6GDHTMP6QLTXJEOPXPCLSO5I3CHIU5U55EMAYCIKUL4)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [0d16e1386ce1…](https://stellar.expert/explorer/testnet/tx/0d16e1386ce17a46dc78c65cd7cc2902855a1eec4ee322ea11e98d613df06f56) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [ea17a340a362…](https://stellar.expert/explorer/testnet/tx/ea17a340a362cfcffe71deb6440aff99887fe088a4d92d9450596876ff2b14c2) | owner 0, artisan 0 | 1100 |
| A third party calls execute | [d71dd8db03ae…](https://stellar.expert/explorer/testnet/tx/d71dd8db03ae978fe1ee59ae5ee81191ee78f5edc4a199cf7e68aef1f983ec89) | owner 1100, artisan 0 | 0 |

## D5 — Bot without funds for fees

The bot cannot pay the network fee: the money stays locked until someone else calls.

- Expected: money stays safe, another caller executes
- Obtained: balances: owner 1100, artisan 0; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDCX3YEO4JIFRQB6ICJBJKILFSCPFPZI7UXQVZZUYOFZ3MPITU3YXSBR), [token](https://stellar.expert/explorer/testnet/contract/CAX6NXQ5KMT4WIIOXMSDJOVDDSEUA2LH3XASWGEXXADB5AFQ463EKVZ7), [commerce](https://stellar.expert/explorer/testnet/contract/CD6G4CVHFMWXIVMGZ2EPJFAMITKGWDGWYZ3OJJ2XFGYKEPTOKWZU2HZU)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [de71a0762c38…](https://stellar.expert/explorer/testnet/tx/de71a0762c3802f7aa83800d08b1aed48636a8ec9461e7a6c592ebefa8996dc7) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [732a7965e5d3…](https://stellar.expert/explorer/testnet/tx/732a7965e5d3f826c76c2b029ac19c33acf7670271f23c40a1bde449caa7e8e1) | owner 0, artisan 0 | 1100 |
| Refused: The unfunded bot calls execute — This account cannot pay the network fee, so nothing was sent. | none | owner 0, artisan 0 | 1100 |
| Another caller executes | [f127bf66aa63…](https://stellar.expert/explorer/testnet/tx/f127bf66aa637478d9400d87f9fb95a0dc35c111ce7f427764dce6dca9b5bf3b) | owner 1100, artisan 0 | 0 |

## D6 — Avalanche of 25 missed deadlines

25 orders (signed as two plans) miss the same deadline; five third parties refund them.

- Expected: 25 refunds
- Obtained: balances: owner 27500, artisan 0; 25 orders cancelled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCU45QXL5H5UDTQYJAYOFZD4X7TH5G4NR2FX2L5D2UGR2Q6OBVASW5M5), [token](https://stellar.expert/explorer/testnet/contract/CCSIIIPCYRPMYWA5CU2YFPEZCZO6VPGXDIF4BJMDF6AQFD5RURP3GEWW), [commerce](https://stellar.expert/explorer/testnet/contract/CBM5W3MQSQY4NFZBKU4IP3ZU3XKCK6P4IXWS2NKWXPUURWTN5E2XWATS)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Plan 1: 16 orders of 1000 signed, 16000 locked | [e5353d09cfd1…](https://stellar.expert/explorer/testnet/tx/e5353d09cfd1bd833725958c6d74cf2e688656ef55ba194876b28354aab70da1) | owner 0, artisan 0 | 17600 |
| Plan 2: 9 orders of 1000 signed, 9000 locked | [f1594d089c7c…](https://stellar.expert/explorer/testnet/tx/f1594d089c7c0f7c75d1c63a0d063760f3f0ec37e92310707e53380b2a90b3a5) | owner 0, artisan 0 | 27500 |
| Order 1: refund | [53e952bed7b4…](https://stellar.expert/explorer/testnet/tx/53e952bed7b4cdd03a120e0eec24c62326481b779a0830aadcacad64424c1d50) | owner 5500, artisan 0 | 22000 |
| Order 2: refund | [93aafd734e57…](https://stellar.expert/explorer/testnet/tx/93aafd734e573bc6ddfa97c7dc652a46ed875192461687f9d5a1160bed4449b1) | owner 5500, artisan 0 | 22000 |
| Order 3: refund | [bb134a015cbf…](https://stellar.expert/explorer/testnet/tx/bb134a015cbf67b6b3d9cb62a1a4c7d4d23fabd9ece51a9924da5e5a52f2d6c5) | owner 5500, artisan 0 | 22000 |
| Order 4: refund | [2c8210d8e5b0…](https://stellar.expert/explorer/testnet/tx/2c8210d8e5b0c373c0b77346ed9dee3a7cdca86e9ba15488d32bea63cf8c9a28) | owner 5500, artisan 0 | 22000 |
| Order 5: refund | [315a8bffda2e…](https://stellar.expert/explorer/testnet/tx/315a8bffda2e12559fab131a6b735cd270c8a0a92592b2934ce40f98e4b46c04) | owner 5500, artisan 0 | 22000 |
| Order 6: refund | [128f45c8b5c3…](https://stellar.expert/explorer/testnet/tx/128f45c8b5c39275854b7fcb8456d9793ee20d407944c3336643e4e39fedff4e) | owner 11000, artisan 0 | 16500 |
| Order 7: refund | [9fa0f7bc2654…](https://stellar.expert/explorer/testnet/tx/9fa0f7bc2654539e6eb0c7b919713ddbff3f77cac26ae7ca49d33fe40c7ab143) | owner 11000, artisan 0 | 16500 |
| Order 8: refund | [1abca16166f8…](https://stellar.expert/explorer/testnet/tx/1abca16166f87f01ab2eab79c6c30b639afe24b8a0ac478848b62c23b14e6501) | owner 11000, artisan 0 | 16500 |
| Order 9: refund | [0dd33c9d5ae5…](https://stellar.expert/explorer/testnet/tx/0dd33c9d5ae5d0a6fac637ce0328f3145fbe8b6b2c7a645feb4a7452ee0b532d) | owner 11000, artisan 0 | 16500 |
| Order 10: refund | [4561250d6a94…](https://stellar.expert/explorer/testnet/tx/4561250d6a94db51f1fd5e78cf77b4bca9fd07856b28f632b3160261b81cb4d6) | owner 11000, artisan 0 | 16500 |
| Order 11: refund | [2af82febe95d…](https://stellar.expert/explorer/testnet/tx/2af82febe95d4265e15ae7799132d1e253789ac5471bc1f39ac3e4293a3e9969) | owner 16500, artisan 0 | 11000 |
| Order 12: refund | [f8ebefc4c9bd…](https://stellar.expert/explorer/testnet/tx/f8ebefc4c9bd3bbf3b9017ed951f9a23c5186929c24be3353d28b85c9073c4a7) | owner 16500, artisan 0 | 11000 |
| Order 13: refund | [3d8b320c9d01…](https://stellar.expert/explorer/testnet/tx/3d8b320c9d013ac597abdba524b77e17227f549fd7e3dc903c8fd9fa8cfdfa6f) | owner 16500, artisan 0 | 11000 |
| Order 14: refund | [ec4b5324b743…](https://stellar.expert/explorer/testnet/tx/ec4b5324b7435f5ca3f03430299b60660f61983280e70d48a2aa24d315273918) | owner 16500, artisan 0 | 11000 |
| Order 15: refund | [1ce0e407242b…](https://stellar.expert/explorer/testnet/tx/1ce0e407242bffed32941f7e46bad729b2d6cd2eb7c98b0718655cf4fa88bcc8) | owner 16500, artisan 0 | 11000 |
| Order 16: refund | [558bc600b2de…](https://stellar.expert/explorer/testnet/tx/558bc600b2def8dadc52732b667f160097cd5badc46577cc0fb8dfece11655fd) | owner 22000, artisan 0 | 5500 |
| Order 17: refund | [6f359a556960…](https://stellar.expert/explorer/testnet/tx/6f359a556960bda22b026e31d8f7520b9916c1c3a566ea04489abcb7ea6b19c2) | owner 22000, artisan 0 | 5500 |
| Order 18: refund | [26503b4aec00…](https://stellar.expert/explorer/testnet/tx/26503b4aec0026bef5901028576452f7ea8d6f87de7e8d302de2d0168f564dc5) | owner 22000, artisan 0 | 5500 |
| Order 19: refund | [3ef4987f8e37…](https://stellar.expert/explorer/testnet/tx/3ef4987f8e37b0cb287b6e8abed0240e34521e4ce54ad91bca93b97342841758) | owner 22000, artisan 0 | 5500 |
| Order 20: refund | [4aa1cacca0b6…](https://stellar.expert/explorer/testnet/tx/4aa1cacca0b69eb43f89d973f696e79e99efca4a49b3ba5e54e9800f556e5263) | owner 22000, artisan 0 | 5500 |
| Order 21: refund | [c29fed5336e4…](https://stellar.expert/explorer/testnet/tx/c29fed5336e41508bfafd4cee2688654003bcf5f0de96dffadde1c70f9d70b6c) | owner 27500, artisan 0 | 0 |
| Order 22: refund | [7e37fdb37872…](https://stellar.expert/explorer/testnet/tx/7e37fdb3787212fbe22a2b16eb2451d8d1c9a9d54c3fa5f6945f6d079fdef5b3) | owner 27500, artisan 0 | 0 |
| Order 23: refund | [6f89bde3d166…](https://stellar.expert/explorer/testnet/tx/6f89bde3d166244ddc48b134eecdcfabc4c8ec3f89f2b197fb1dddd97585a803) | owner 27500, artisan 0 | 0 |
| Order 24: refund | [2e6e0178ffe0…](https://stellar.expert/explorer/testnet/tx/2e6e0178ffe0dbfb8b590049ab77bb1a79a258e1ea758f193a69466d84517558) | owner 27500, artisan 0 | 0 |
| Order 25: refund | [dcc28167754a…](https://stellar.expert/explorer/testnet/tx/dcc28167754a7eb49c99ff4b74e80c73fcda877123bdeddc082189b26650ea96) | owner 27500, artisan 0 | 0 |

## D7 — Contest then agreement

The contested money stays locked until owner and artisan both sign a split.

- Expected: artisan 700, owner 300 (bond back to the artisan)
- Obtained: balances: owner 300, artisan 800
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAF2NMCLYGUJJDTJU673JZ2XU77QRJSQ7KV2GCVEDWG37EUQ62BAVRCL), [token](https://stellar.expert/explorer/testnet/contract/CCW4IVQPGX4WYOTGGF5H3JHIWFZ4XUTAHBSADPFRFKQCYMZEEFOK5VUL), [commerce](https://stellar.expert/explorer/testnet/contract/CC2E3IZ3UP7DIT4DPQXZHIFCAL2NA5R3VOBL7AAN5BWNWYQWQDYFEH75)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [9633c26419b1…](https://stellar.expert/explorer/testnet/tx/9633c26419b1ef44496c389c8cbd3c424f58797022864395a00bb3143d857b2b) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [ebd0ae0fc7f7…](https://stellar.expert/explorer/testnet/tx/ebd0ae0fc7f74fec88cba2c1e3b3294fefad0898e5099ca4e55601a31721f144) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [7b59258c9525…](https://stellar.expert/explorer/testnet/tx/7b59258c9525e076496cba06173d6957468ab4075451208fdfd4d543e9cc9daf) | owner 0, artisan 0 | 1100 |
| Foreman validates | [b1fd2cd67fb3…](https://stellar.expert/explorer/testnet/tx/b1fd2cd67fb3d1a09534c448e796a5218d7d8ae2213810988cf467a48a4026a5) | owner 0, artisan 0 | 1100 |
| Owner contests | [fe5940888f39…](https://stellar.expert/explorer/testnet/tx/fe5940888f39f68a628c21ff3a46990a95346395620b8673d6c09c90e6d3d27e) | owner 0, artisan 0 | 1100 |
| Both sign a 700 / 300 agreement | [761ad3867815…](https://stellar.expert/explorer/testnet/tx/761ad38678150e6d898652f106c40a2fb4b3de98bd5bfbe9b03c7f7cbc263220) | owner 300, artisan 800 | 0 |

## D8 — Blocked after validation, no agreement

No agreement: after the blocking delay the foreman's last word, a validation, applies.

- Expected: artisan paid once the blocking delay is over
- Obtained: balances: owner 0, artisan 1100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAWPDDXYL7WZOEDENUAIX4GZWAGQSJJ52LQN5TXICOONE3UCGM5DPFGL), [token](https://stellar.expert/explorer/testnet/contract/CCOKX35UUMMXJSJP6TKAZMAELHPJK6DEUKT2COW57VRWFOFA4ONQIYED), [commerce](https://stellar.expert/explorer/testnet/contract/CB3FSYJ5ANBDX5XLEJ2VMAXWLIJ44464OAYILF6NHTPT7UC2GE6Y4FCY)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [2640b51d2e32…](https://stellar.expert/explorer/testnet/tx/2640b51d2e329cc384d4282bc24eefb83595ee574b6c072379c41b2ffbe712ca) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [d89b0d54d6ea…](https://stellar.expert/explorer/testnet/tx/d89b0d54d6ea6257a8866877af529f298e72bb6f5bf332a53434a95c0348604b) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [8c54930ebd0d…](https://stellar.expert/explorer/testnet/tx/8c54930ebd0d233b1b5bbf2b31e2ab3c06c21a7d7ba79d8895a36656829dcb20) | owner 0, artisan 0 | 1100 |
| Foreman validates | [abe26896455f…](https://stellar.expert/explorer/testnet/tx/abe26896455f35084acc7b11ff3b96082aba773b3f32acb1a07a720a8f56c30e) | owner 0, artisan 0 | 1100 |
| Owner contests | [94adbf979487…](https://stellar.expert/explorer/testnet/tx/94adbf97948788f4de342a2c233da6348176d8cbd58ed64f40203c930c860f67) | owner 0, artisan 0 | 1100 |
| Refused: Execute during the blocking delay — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Third party resolves the block | [6edf9670a8dc…](https://stellar.expert/explorer/testnet/tx/6edf9670a8dc4b34022645ed2358e3c4ec4cfbe692b7e439a93387dc91d12a37) | owner 0, artisan 1100 | 0 |

## D9 — Foreman refuses the work, no agreement

An explicit refusal applies after the blocking delay: the owner gets the money and the bond.

- Expected: owner gets 1000 plus the 100 bond
- Obtained: balances: owner 1100, artisan 0
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDRCVJZOK6SA3IA6UL6WQG52S3LBR4SCCOL5VQ4GGHMOLNMLRTF3EZ7T), [token](https://stellar.expert/explorer/testnet/contract/CD5FLOBI2VR2IQ73VRP4FSIN7Z5KFM3ZQ4VH3LFRAJPEF5FPQ4542ALZ), [commerce](https://stellar.expert/explorer/testnet/contract/CC7PMMZ6VYR7AQAJPWFUX2PGMHXFATLSNFKJGMBOE3CGEZSZNTTSOZ4G)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [e0578a1ec525…](https://stellar.expert/explorer/testnet/tx/e0578a1ec52577bdd952706e7077a40a2467266245a4f976fdcde9c211af6c53) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [0a3e5659715b…](https://stellar.expert/explorer/testnet/tx/0a3e5659715ba1c40deed1d7fd3b9419c3d35238e9c8c91a846c0314123c0b41) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [97d66bd9e26c…](https://stellar.expert/explorer/testnet/tx/97d66bd9e26c760422906e8426f5f5563a35402306e39176cd32645105377562) | owner 0, artisan 0 | 1100 |
| Foreman rejects the work | [d67de7e4c241…](https://stellar.expert/explorer/testnet/tx/d67de7e4c24192066bf40d917c300a13dcbae9349e22da6af1ace2756533d2cf) | owner 0, artisan 0 | 1100 |
| Third party resolves the block | [8604972fbe92…](https://stellar.expert/explorer/testnet/tx/8604972fbe92766031bb7b41e940aacfaa2898591c90de3a7be8c4577fb8e6e6) | owner 1100, artisan 0 | 0 |

## D9 bis — Silent foreman

A foreman who never answers means the contract did not work: each side takes back its own.

- Expected: each takes back their own: owner 1000, artisan the 100 bond
- Obtained: balances: owner 1000, artisan 100; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDPXRRMSUTAICEJRRCWOEHCULYU3IWAKXU4QQIMB6P3VPA7Y7AOJMDG7), [token](https://stellar.expert/explorer/testnet/contract/CA7WYEQKP5IZFIYRAB34QDA6MUSVY75HTHB4APEL3MPSF7FZJCWSJ7V3), [commerce](https://stellar.expert/explorer/testnet/contract/CD6EFQWVE6ETOGMZSD2B7AAISH5YVPPETA4YBNOSCJACBVSMQHIE6SYG)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [5ee05a49b4d7…](https://stellar.expert/explorer/testnet/tx/5ee05a49b4d79b046cc693499b383b97c2f0f5f4d261fa1b48759b64f9cf0ec9) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [3b7981082860…](https://stellar.expert/explorer/testnet/tx/3b79810828602b94f48af53136f30a10454fe1e81db3cdaa62ba8f6e17adc48c) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [faefc6cb6151…](https://stellar.expert/explorer/testnet/tx/faefc6cb615170189a01e84252a01bab8500d4fb5f1c61817ae2145b71783563) | owner 0, artisan 0 | 1100 |
| Refused: Execute while the foreman may still answer — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Third party resolves the block | [9459668a0f3e…](https://stellar.expert/explorer/testnet/tx/9459668a0f3e909892418aa0ad65e4d1e29f00c4128606eefb2b5c4ec3f7de28) | owner 1000, artisan 100 | 0 |

## D10 — Too early or twice

execute is refused before the date and has no effect afterwards.

- Expected: refused before the date, no effect after
- Obtained: balances: owner 1100, artisan 0; 2 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CB5CNVCMIA7TYWVRND4MYMORQAZY2IYZUVR7IFQE5Z3YC5TWMTAM5INH), [token](https://stellar.expert/explorer/testnet/contract/CA23PAWMZQK3SG4X6TS5SZXMRB6UMSCZ4KJXN4FDHL2YBBPJPHDQ26IN), [commerce](https://stellar.expert/explorer/testnet/contract/CAU4DXAXFHS4L5HCWS6HATMJREZCP3OD6JBZZR43ET4QARYYHOOTO4AK)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [46ae89ee681c…](https://stellar.expert/explorer/testnet/tx/46ae89ee681c92a85c95bc1a8d3ed0600559343b4ad68653991352f9546c293a) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [3d1fb87969e6…](https://stellar.expert/explorer/testnet/tx/3d1fb87969e695b4636e55e7012639e2a362654f43d0308724d125391d960f9e) | owner 0, artisan 0 | 1100 |
| Refused: Execute before the deadline — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Execute once due | [1c7e5c182b1c…](https://stellar.expert/explorer/testnet/tx/1c7e5c182b1ccff1226c84183619c8544e726b3e72395fb07304892180a0e3c7) | owner 1100, artisan 0 | 0 |
| Refused: Execute a second time — The order or the round is not in a state that allows this action. | none | owner 1100, artisan 0 | 0 |

## D11 — Owner tries to take the locked money back

Before the deadline the owner can neither execute nor sign a refund alone.

- Expected: refused, money stays locked
- Obtained: balances: owner 0, artisan 0; 1100 still held; 2 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAILRR3CT5WKU7MF4KVC25FR7DDRUJBXJSSBW6SLLQSVJXB2ORFVQIFL), [token](https://stellar.expert/explorer/testnet/contract/CC77JPJ637EKESAWNDLXXYRALLJI6YCZMLINHZ7QNGDNSXZ3EB3K57FF), [commerce](https://stellar.expert/explorer/testnet/contract/CBVXNHZSAPZYTVVSAYPTI5LPBG7BMQFXJA7OPQFHTAIM47R5LFUKEEZB)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [287bcaf714c3…](https://stellar.expert/explorer/testnet/tx/287bcaf714c3a2db4e3705ceabc5f329f075eda75e9d4eb1413fa590782e25a0) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [4f92ab4e1668…](https://stellar.expert/explorer/testnet/tx/4f92ab4e1668cfcd8d60637dcd107ecea9982863df292f229b19bafa0779de53) | owner 0, artisan 0 | 1100 |
| Refused: Owner calls execute before the deadline — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 1100 |
| Refused: Owner signs a full refund alone — A required party did not sign, so the contract moves nobody's money. | [a0735c558e17…](https://stellar.expert/explorer/testnet/tx/a0735c558e17fe41b8a118dea7edd713831c7f0b15893e320b715fccf383622b) | owner 0, artisan 0 | 1100 |

## D12 — Advance then default

An advance larger than the bond is at risk, and shown before signature.

- Expected: owner gets 700 plus the 100 bond; 200 are lost, as shown before signature
- Obtained: balances: owner 800, artisan 300; 200 at risk, readable on the chain before the owner signs
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBL6XVZX7R3KFZ2KQNOQH3MLHHLZKVGOSZ7O5FSDQEDMHJROB2EJVMJT), [token](https://stellar.expert/explorer/testnet/contract/CBNY2SEMDH66JA4OO4FWVPLZZCV7UB3ZFGVEEKCY5LWJ45DUQJQHCNR5), [commerce](https://stellar.expert/explorer/testnet/contract/CAB6XSMFCI54QWFBF3JT57I2EYNGE2MJWKVTVUEZAUF5RICMVH32Y34G)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [c32484e51ba8…](https://stellar.expert/explorer/testnet/tx/c32484e51ba84b342cd225d6f1d3749216a5b4b9f0b3de4664f5ab9713369982) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [4c3d5789c2ed…](https://stellar.expert/explorer/testnet/tx/4c3d5789c2edf350eaeb20ec87b681c23da25eef71239bc9437034f28156ad9c) | owner 0, artisan 300 | 800 |
| Third party calls execute | [222b7f241239…](https://stellar.expert/explorer/testnet/tx/222b7f241239be609f1c77b3d6d08e4e5663733b4d26924a8b29c9a8cacd589d) | owner 800, artisan 300 | 0 |

## D13 — Reservations never lifted

The part under reservation, and its share of the bond, go back to the owner.

- Expected: artisan 900 plus 90 of bond, owner 100 plus 10 of bond
- Obtained: balances: owner 110, artisan 990
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CB7VKGBL5BO3FU2JYNK2QBHW5GS5Z2A7EIILIGTTHT57Q7NYXCFKEP6Q), [token](https://stellar.expert/explorer/testnet/contract/CAFURRX47E5XSS5QAF3QZD7BGKEWJVFIE53H3UTS27LMMVM76HBXSVX5), [commerce](https://stellar.expert/explorer/testnet/contract/CDMWU3T3AK5JI5FYAMBVZ26F3TOG6UYTJN2SHU7PVXYTGPR6YC3SIFMO)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [27425ab60f14…](https://stellar.expert/explorer/testnet/tx/27425ab60f144d8ac35a713542547d222f5b8ea62a0e55607130163c276a522d) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [f39404e5ea34…](https://stellar.expert/explorer/testnet/tx/f39404e5ea34169195fdbb1882bd94ac18d1cab9628e611f154bbc2a345fc7f4) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [e470404186b2…](https://stellar.expert/explorer/testnet/tx/e470404186b2e366e1f26c647f51ea70052f290f7d04003cb1a6f12ff3e5b88b) | owner 0, artisan 0 | 1100 |
| Foreman validates 90 % with reservations | [ba128def2766…](https://stellar.expert/explorer/testnet/tx/ba128def276691a4f39f990f7667c89fa9b41a1fd0cf93de57fb2df13cd5e5d2) | owner 0, artisan 990 | 110 |
| Third party resolves the block | [e0507d147859…](https://stellar.expert/explorer/testnet/tx/e0507d1478591324ff3c470f3d93e34cb64e3bc65feba136ab95c28ae126ff91) | owner 110, artisan 990 | 0 |

## D14 — Unilateral foreman replacement

Neither side can change the foreman alone.

- Expected: refused
- Obtained: balances: owner 0, artisan 0; 1100 still held; foreman unchanged; 2 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBGSNMKQDYKTFFGBX5HVFDO2NAZWKXVHDAOUQJZOHWVI3JJAZQ7PXKQW), [token](https://stellar.expert/explorer/testnet/contract/CAUZYEXQ7MBWN3EWJCEXNTWZ7U6BNMKVAWGZXD63EYS7D2S4HBD53FZV), [commerce](https://stellar.expert/explorer/testnet/contract/CA3Z2QLBL64XIOKRKYVXASN5RKTK6QLKIW4IMS3T3P4AQH6L4XGQQ55Z)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [4e4d1e501b85…](https://stellar.expert/explorer/testnet/tx/4e4d1e501b856bd234233e3497e387f69419572427fce8c7e2c1702b9f27ba5b) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [d45aa1dad0f5…](https://stellar.expert/explorer/testnet/tx/d45aa1dad0f599bc68ffb235eb894262094ed9727d1ff1e8a822f4967d7b46a6) | owner 0, artisan 0 | 1100 |
| Refused: Owner alone replaces the foreman — A required party did not sign, so the contract moves nobody's money. | [9a2208e299c7…](https://stellar.expert/explorer/testnet/tx/9a2208e299c7aea98dc680fdf4859dad75cda32da5d08862b17c0e75c9cc97ff) | owner 0, artisan 0 | 1100 |
| Refused: Artisan alone replaces the foreman — A required party did not sign, so the contract moves nobody's money. | [cfa2ff355da2…](https://stellar.expert/explorer/testnet/tx/cfa2ff355da2e1f7cf4d1a327e61aaeadf97a266885a83a9ac68e4db0bc8c73f) | owner 0, artisan 0 | 1100 |

## D15 — Defect found during the warranty

The foreman blocks the retention; without agreement it goes back to the owner.

- Expected: retention blocked, then back to the owner without agreement
- Obtained: balances: owner 50, artisan 1050; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CA3CMMNRD2AKSOXXGNNBRGN5R6FD3WKWCLQ75JDM2OUF3U7JAF4HW7PX), [token](https://stellar.expert/explorer/testnet/contract/CC57MZFKJ5ZB56R7NQ4OHZ4E7VQJKVRNSFFUIXCTRFM6Z6XUTTHGCO3H), [commerce](https://stellar.expert/explorer/testnet/contract/CCJKIL3COIQ4D6QVBFIMXDHE2LE4M7FVHENR5AMIR2P5ISDMZ3S5KVP2)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Order: artisan proposes 1000, bond 100 | [fea925ef2991…](https://stellar.expert/explorer/testnet/tx/fea925ef2991dd2b201c3543494f0bd4b7132762436e869c3ea118f939979116) | owner 0, artisan 0 | 100 |
| Order: owner signs, 1000 locked | [856b9571eafd…](https://stellar.expert/explorer/testnet/tx/856b9571eafd2f0619f062bf6603f4b76cfe797f6c72439fcc9a5907e50d56e3) | owner 0, artisan 0 | 1100 |
| Order: artisan declares the work done | [2178adfbcd8e…](https://stellar.expert/explorer/testnet/tx/2178adfbcd8e13a0e877424e6c3589e8234b75c0561ccf7e6fa09651f1a70960) | owner 0, artisan 0 | 1100 |
| Foreman validates | [172dcc0cf454…](https://stellar.expert/explorer/testnet/tx/172dcc0cf454132760e4df1966fa64abc7bc8269ba983b42b66253e61902d3ae) | owner 0, artisan 1050 | 50 |
| Foreman reports a defect | [0c6243fcf151…](https://stellar.expert/explorer/testnet/tx/0c6243fcf15187a65019b834853fca7fb66ed60f89226e8d45d7a148097d2547) | owner 0, artisan 1050 | 50 |
| Refused: Execute at the end of the warranty while a defect is open — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 1050 | 50 |
| Third party releases the retention to the owner | [0e8a927c2141…](https://stellar.expert/explorer/testnet/tx/0e8a927c2141fcf1b595fb61417670d192f833f3bed309cbd1c884957cd279a7) | owner 50, artisan 1050 | 0 |

## C1 — Regular check-ins up to the cap

Time is paid while check-ins last; 5 % is kept for a warranty.

- Expected: artisan paid the full 600, retention after the warranty
- Obtained: balances: owner 0, artisan 600
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCW4HIWHGZZAHMJB4WE6UPFE45E2R5YDOXZL5C3TXWFUD3ECBUCEHVJU), [token](https://stellar.expert/explorer/testnet/contract/CC2PW3GSMQ774KLT6AFRPYA2UHYI65BBAQ54RVON4F2CRQ2U5JHRSGTQ), [commerce](https://stellar.expert/explorer/testnet/contract/CD6JRAZOTDL6BJ3FOITZVVREBO4TDIYGD4LJEUF5TYQGPZMZLDHMLZ3T)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 600 locked, 5 per second | [d19f4406a244…](https://stellar.expert/explorer/testnet/tx/d19f4406a2447052dc990256a641e6349a6a189131343b0b0f15f30d6d02640e) | owner 0, artisan 0 | 600 |
| Artisan checks in | [129f40098b14…](https://stellar.expert/explorer/testnet/tx/129f40098b148d1e25926339787974371e3ec7ca3ebaa471bd8cbc8f7e57f69a) | owner 0, artisan 0 | 600 |
| Artisan checks in | [3f06be08b1bc…](https://stellar.expert/explorer/testnet/tx/3f06be08b1bcdc380c24b4f0c3d6d4e8265612732541c8e9d017aaa7058ed289) | owner 0, artisan 0 | 600 |
| Artisan withdraws what is earned, minus retention | [5cb693aa50c8…](https://stellar.expert/explorer/testnet/tx/5cb693aa50c8d8a0486313631573595d128edc727b91c04696ccd0bee0375ebf) | owner 0, artisan 190 | 410 |
| Artisan checks in | [9b13aa2ed05f…](https://stellar.expert/explorer/testnet/tx/9b13aa2ed05f182bc9bd53cb7ff358d0ba8164d802df1de4b10700e141dd4b64) | owner 0, artisan 190 | 410 |
| Artisan checks in | [6e5efd269a04…](https://stellar.expert/explorer/testnet/tx/6e5efd269a04fc34fcc585473aae9426d806c6d54698fa87a25c6a733e215374) | owner 0, artisan 190 | 410 |
| Cap reached: third party closes the stream | [d86d09c621fd…](https://stellar.expert/explorer/testnet/tx/d86d09c621fd88d0fc69da63bfbda0bb7e05e4ee290d78bdecc26d5c9e020fec) | owner 0, artisan 570 | 30 |
| Third party releases the retention | [d58178a5132b…](https://stellar.expert/explorer/testnet/tx/d58178a5132bc6e2608e0b168c46763ed55a82d135ec6730b616539eb881a103) | owner 0, artisan 600 | 0 |

## C2 — Artisan stops checking in, owner stops

One check-in covers one window: that time is paid, not a second more.

- Expected: artisan paid up to the end of the last window (150), 750 refunded
- Obtained: balances: owner 750, artisan 150
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCBVTNZWIQ4MKII4372MUBQSHGLXTJDA3FYDEFS5IJXDK5LM6GVUL6RY), [token](https://stellar.expert/explorer/testnet/contract/CD7XMK6ZOVD7AP65TPVJPSU3L3IXBOIJNH2V5PZUFAXI3CC3YDAFRGUL), [commerce](https://stellar.expert/explorer/testnet/contract/CD3R6NYJ7SMGLI3FBN5PYCVM56KNWTLUD3ZEGTX3D56JY5SGX2NSZA5W)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 900 locked, 5 per second | [fb19d672beb6…](https://stellar.expert/explorer/testnet/tx/fb19d672beb6eb51cea29fd39a3c28b3d1624305c76869e3ac4ddb67a311bf08) | owner 0, artisan 0 | 900 |
| Artisan checks in | [6920956b8bab…](https://stellar.expert/explorer/testnet/tx/6920956b8bab8dfc9d0c42088e71e705e22498f79b9417dc94146b2322c1ca5a) | owner 0, artisan 0 | 900 |
| Owner stops the stream | [adb9429e6164…](https://stellar.expert/explorer/testnet/tx/adb9429e616417bcd69b0d77ba081406c01c896cdeeb69ea12b65184d3dc3f39) | owner 750, artisan 142.5 | 7.5 |
| Third party releases the retention | [3250ecb7d944…](https://stellar.expert/explorer/testnet/tx/3250ecb7d9441452f8d04874c0f4f481260155ba18871af77404f459cb20f0cc) | owner 750, artisan 150 | 0 |

## C3 — A second artisan takes over

After the first one stops, the owner takes back the remaining 750 and a new stream pays another artisan from it.

- Expected: new stream on the remaining 750: each artisan paid 150, owner gets 600 back
- Obtained: balances: owner 600, artisan 150, second 150
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBXJAG5WSMXMSKZD3GMYTMMOBWRDDO257ZS74MDKWKGA3EAXYF5SFIOA), [token](https://stellar.expert/explorer/testnet/contract/CBDUARMVBA5DOVVNMXFKII7JVXJLNOC34PJKG5SBUU5ZU47CDZC2B5BW), [commerce](https://stellar.expert/explorer/testnet/contract/CDDTFEJDTGTWTUR22ACPIOWDENVMJ4IXZIQCJSA545USOLKP52YUICVN)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 900 locked, 5 per second | [3fcab22a8595…](https://stellar.expert/explorer/testnet/tx/3fcab22a859584744f9d7a2c8c9482d7550fb980291274f6b6360cb78ed40de8) | owner 0, artisan 0, second 0 | 900 |
| Artisan checks in | [bf82d1916f26…](https://stellar.expert/explorer/testnet/tx/bf82d1916f2674b35808898911564b0bfe8077f56cc19a13aa59371415e2be8c) | owner 0, artisan 0, second 0 | 900 |
| Owner stops the stream | [321024601fc9…](https://stellar.expert/explorer/testnet/tx/321024601fc9ae32ec1cef91760490000f437d1d549d18fbf9e9fc21cfed9679) | owner 750, artisan 142.5, second 0 | 7.5 |
| Owner takes back the remaining 750 | [6a79d932865e…](https://stellar.expert/explorer/testnet/tx/6a79d932865ea25bc41959cfdf7bee8b37665c5566b57c514601b7bee998aa06) | owner 0, artisan 142.5, second 0 | 7.5 |
| Owner and artisan open a stream: 750 locked, 5 per second | [a6af22316584…](https://stellar.expert/explorer/testnet/tx/a6af22316584d6b447737aee7bb6dd9c96e6fd6f3a49d3bc468202288fa28dbd) | owner 0, artisan 142.5, second 0 | 757.5 |
| Second artisan checks in | [958c463bd3d1…](https://stellar.expert/explorer/testnet/tx/958c463bd3d1f818780612799007ccccdc102572963c4e21dac1d68f2e9eba3e) | owner 0, artisan 142.5, second 0 | 757.5 |
| Owner stops the stream | [cc513635543f…](https://stellar.expert/explorer/testnet/tx/cc513635543ff7c7460241f1a51b9d00cd2b47ffbe80283db761927d520a2ffa) | owner 600, artisan 142.5, second 142.5 | 15 |
| Third party releases the retention | [446344292f0c…](https://stellar.expert/explorer/testnet/tx/446344292f0c23ae4a83ba4d6a3619ffd93d7c65d6c4e8382b24ec5e0a5fa5fd) | owner 600, artisan 150, second 142.5 | 7.5 |
| Third party releases the retention | [c35c08693e1a…](https://stellar.expert/explorer/testnet/tx/c35c08693e1a2ea3d8bf3057b8d8099fbeb2634416687731d9fa6c00944e5d85) | owner 600, artisan 150, second 150 | 0 |

## C4 — Stopped midway

The owner stops during a window: what is earned is the artisan's, the rest comes back.

- Expected: earned amount to the artisan, the rest to the owner
- Obtained: balances: owner 775, artisan 125; 25 paid seconds at 5: artisan 125, owner 775
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDAFWGTHK3C6PTZLMRCFK6D6G5ZMEI6EGLEIJW7E67GTY4GA2MGQHWCV), [token](https://stellar.expert/explorer/testnet/contract/CDKPITQJZMZY6ML53MEMSZEFRFUUI5LO72PLB3WMENDL2LGIQ4PPS5VO), [commerce](https://stellar.expert/explorer/testnet/contract/CCDFZAGXCF3JRYB3VJEAPAON3HNAB4PMRGLNZVX2BMEGQOBMXCUCGLJJ)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 900 locked, 5 per second | [f1ffc5853320…](https://stellar.expert/explorer/testnet/tx/f1ffc58533204b0d0f1db899834dee54a96ee2e5830c5aba63a8ca08d3197ebe) | owner 0, artisan 0 | 900 |
| Artisan checks in | [558e87f7e35f…](https://stellar.expert/explorer/testnet/tx/558e87f7e35f97da2a86eb9075562b95a7cce96643a997eafdc0998802d579ea) | owner 0, artisan 0 | 900 |
| Owner stops the stream | [144dc3bbd4c6…](https://stellar.expert/explorer/testnet/tx/144dc3bbd4c6b00424836a9ecea2a9f99cd09fd2c0b0181aafd0728ecc762c8a) | owner 775, artisan 118.75 | 6.25 |
| Third party releases the retention | [e9203da1d97c…](https://stellar.expert/explorer/testnet/tx/e9203da1d97c61fdfe579c83b7bf0ebf3fe52255514d3774afafeb0401b793a9) | owner 775, artisan 125 | 0 |

## C5 — Owner pauses for too long

Past the allowed pause the artisan can stop himself, with the same split.

- Expected: artisan stops the stream himself, same split
- Obtained: balances: owner 800, artisan 100; 20 paid seconds at 5: artisan 100, owner 800; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAXXYVWX7M7ZTLX3AXFIAD6SAWS22W6LXT3GGKEJSCVUJRLUQU3ZOBJ4), [token](https://stellar.expert/explorer/testnet/contract/CDEUECN2J5IU4CKVGPL4DLWXFSMXNFWQWC4AURHJUVUXECBGYQ5XBL3J), [commerce](https://stellar.expert/explorer/testnet/contract/CDNUG72DRWLWNKYNU3LUDWOYJKJGP54QSI2DXJSY4E6YOF6IJCSKWWTR)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 900 locked, 5 per second | [4036b1e86ca7…](https://stellar.expert/explorer/testnet/tx/4036b1e86ca795a26631784fc49f65b44ac29eb5aee15688bf8d7ed2402e2b44) | owner 0, artisan 0 | 900 |
| Artisan checks in | [befff2877dc1…](https://stellar.expert/explorer/testnet/tx/befff2877dc11c2db4be796872853fb8b5a531c8e1befd0213d54860c143fe7a) | owner 0, artisan 0 | 900 |
| Owner pauses | [3c61eb0e11e7…](https://stellar.expert/explorer/testnet/tx/3c61eb0e11e72246dfb36c983ab2dc766bcda27d5f7c89045edd3a85b90e4119) | owner 0, artisan 0 | 900 |
| Refused: Artisan stops within the allowed pause — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 900 |
| Artisan stops the stream | [a53343beac2f…](https://stellar.expert/explorer/testnet/tx/a53343beac2fa4574a42f18a932d384f58130a7902bc3c386c1a9bfdf3db8847) | owner 800, artisan 95 | 5 |
| Third party releases the retention | [2a707f6c1342…](https://stellar.expert/explorer/testnet/tx/2a707f6c1342a22dad9be0d4505b8e4b3e635d1775367f9be9ddc8fcbfbb90d0) | owner 800, artisan 100 | 0 |

## C6 — Check-in, withdrawal or stop by the wrong person

Each action belongs to one party.

- Expected: refused
- Obtained: balances: owner 500, artisan 100; 20 paid seconds at 5: artisan 100, owner 500; 4 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAOZ2HKD2V6WRWNUQ4VYMV2JLXKCO4QFTKJUK65D3ZVKRXBBPIBVT7JU), [token](https://stellar.expert/explorer/testnet/contract/CA66AL32RGE5DAZHYWGB2X3TRL2IO3SK74BCL23GW7E6NA2VXKWRHAJ3), [commerce](https://stellar.expert/explorer/testnet/contract/CDUE3REQ3LHTE7HNBK57SLP3SOE3Y4JHPFM3DHGRQ3OJUOCXEPV3MEQN)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Owner and artisan open a stream: 600 locked, 5 per second | [d831dd90817f…](https://stellar.expert/explorer/testnet/tx/d831dd90817f427e500bf046dfa3aeb65ef2ed234860ffde8089e99bae345264) | owner 0, artisan 0 | 600 |
| Refused: Owner checks in instead of the artisan — A required party did not sign, so the contract moves nobody's money. | [43a7948914f5…](https://stellar.expert/explorer/testnet/tx/43a7948914f52ec8aa404ceba6358959893ba46ba2d62ae57a5e60396c191e08) | owner 0, artisan 0 | 600 |
| Artisan checks in | [230424b62442…](https://stellar.expert/explorer/testnet/tx/230424b62442064ca7434f6ffc40ab9e22074fe976871d4a3d2f129f41579d68) | owner 0, artisan 0 | 600 |
| Refused: A stranger withdraws — A required party did not sign, so the contract moves nobody's money. | [75793d6d6206…](https://stellar.expert/explorer/testnet/tx/75793d6d62068bb08e84b0d3d10863880ab979975331a0acdbd52de0fe79cb5a) | owner 0, artisan 0 | 600 |
| Refused: A stranger stops the stream — This account is not allowed to do this. | none | owner 0, artisan 0 | 600 |
| Refused: Artisan stops without a pause — Too early: the date that permits this action has not been reached. | none | owner 0, artisan 0 | 600 |
| Owner stops the stream | [b06a8dda855e…](https://stellar.expert/explorer/testnet/tx/b06a8dda855e0379a72b9edde9499ec1ed8c271e1861a278f91fad2d2f644224) | owner 500, artisan 95 | 5 |
| Third party releases the retention | [c8fa51b75323…](https://stellar.expert/explorer/testnet/tx/c8fa51b7532373a56901eeac6dfb316aa310b6b20a615e39c0245cd1c7a0d44c) | owner 500, artisan 100 | 0 |

## B1 — Debt loop A to B to C to A

Each owes the next 1000 and nobody has money: the loop cancels out.

- Expected: everything settled with no money
- Obtained: balances: a 0, b 0, c 0; all debts settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CC5CNDUSNEOZUU7THGETNF6MMCCOGHBP2ZQHOWDVJ6SCJ5MOVIBSKEN7), [token](https://stellar.expert/explorer/testnet/contract/CCO3WCFKI5VNBAGPP4NO562SSHO3JOMVUSZNV7LKWMZD4QT5B5MA3JVI)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a records a debt of 1000 to b | [a02feb6100a1…](https://stellar.expert/explorer/testnet/tx/a02feb6100a1b9f89e6887c22d2f6cd360cebb466aecf147869bc5bd151ef2c5) | a 0, b 0, c 0 | 0 |
| b records a debt of 1000 to c | [33aa8321f881…](https://stellar.expert/explorer/testnet/tx/33aa8321f881573c2c6c67b9cd957045b51c7d9c944f63053ffe0cc7a429936c) | a 0, b 0, c 0 | 0 |
| c records a debt of 1000 to a | [ddecc86c9f5e…](https://stellar.expert/explorer/testnet/tx/ddecc86c9f5eb2b34442445fb1652baee939f46314f6899f885e9f9fec045dcb) | a 0, b 0, c 0 | 0 |
| Round closed: everyone is solvent | [9069bca7482a…](https://stellar.expert/explorer/testnet/tx/9069bca7482acf08245505351114e07ae27689aa6a19288cf5931e3e1ba53c52) | a 0, b 0, c 0 | 0 |

## B2 — Only the difference moves: 1000 against 800

A owes B 1000, B owes A 800: 200 are enough.

- Expected: 200 move
- Obtained: balances: a 0, b 200; all debts settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCOFIHVLNZBO27ZB2Q7BGX5FMXGI2Y4X35V52GSIJJ74M24BNII2PRCN), [token](https://stellar.expert/explorer/testnet/contract/CDLAHJ5XQVBJLKWGYAADSIWWSGGBA427TCJT2AZG2EHT7V7LQZIKTOPZ)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a deposits 200 | [d9a0f39a46fa…](https://stellar.expert/explorer/testnet/tx/d9a0f39a46fac53a43391b7377d5210ec6a86f6430c0186361bf5e1242c749a2) | a 200, b 0 | 0 |
| a records a debt of 1000 to b | [aa7f41969a15…](https://stellar.expert/explorer/testnet/tx/aa7f41969a15012a2c510d1722c3be80871bd8f5f11ab041085653ae61804d23) | a 200, b 0 | 0 |
| b records a debt of 800 to a | [41350a61980a…](https://stellar.expert/explorer/testnet/tx/41350a61980a2c7f9b8ada16c491373a92c0ee4d4e986c8fdb9af58731f51081) | a 200, b 0 | 0 |
| Round closed: everyone is solvent | [36eaa163e42f…](https://stellar.expert/explorer/testnet/tx/36eaa163e42fd30a5082b93234e03267c759604395df203f17d44f83254af1b7) | a 0, b 200 | 0 |

## B3 — Timber pilot case

46,000 of invoices and 11,000 of cash: paying everything or nothing settles 0, largest first 9,000, the solver 22,000.

- Expected: 0, 9000, 22000 with the solver
- Obtained: balances: joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000; 2 invoice(s) still open; all or nothing 0, largest first 9000, solver 22000
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBYCAGJ4KZTALUWGTXZG3P4ZNTPURX73RPZSCBNKUKA4F3M3LAQ2ATCE), [token](https://stellar.expert/explorer/testnet/contract/CADWCMQBPIXXGSLDTVNRZR6FHTCP4CEC3S6YUMCWBVTXTRZRVEXYSO7T)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| joinery deposits 10000 | [916450ed8f19…](https://stellar.expert/explorer/testnet/tx/916450ed8f19f39efba0ffbb71c696f3b056a6b1e53098747a38a430f106512d) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 0 | 0 |
| wholesaler deposits 1000 | [5edf8fb3326f…](https://stellar.expert/explorer/testnet/tx/5edf8fb3326f4c0f7e6bc87a1466a368435706dd89ec121d781d6e2dbe7f619c) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| joinery records a debt of 9000 to wholesaler | [982026d7b3d5…](https://stellar.expert/explorer/testnet/tx/982026d7b3d5c2eca8daf1898ba9f954fcaee45cbeb08b71a454a5a97504fc67) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| joinery records a debt of 6000 to trader | [c2572d2a2cfa…](https://stellar.expert/explorer/testnet/tx/c2572d2a2cfaaef49649f2a27463c80ddf02e3a6658e57d27eaffac57d93eb8d) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| trader records a debt of 6000 to haulier | [48105b6bf64f…](https://stellar.expert/explorer/testnet/tx/48105b6bf64fe64fb9edc4dc097da78a35f8edddef40e627e7326336cc3b6a72) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| haulier records a debt of 6000 to workshop | [a7e545a6ea20…](https://stellar.expert/explorer/testnet/tx/a7e545a6ea20ff349f2ffa0ee8a9b2b15372ee73b5cf270e0bfb32ee6c26104e) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| workshop records a debt of 4000 to joinery | [95c5115fa5ee…](https://stellar.expert/explorer/testnet/tx/95c5115fa5ee11783c2406f5b55f4ad06cfbb2f116061e8543933a44991f95af) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| wholesaler records a debt of 15000 to haulier | [d885d26801ab…](https://stellar.expert/explorer/testnet/tx/d885d26801ab6497310ddcefdb5950b3aa919ff1fadf0211c183ffd50feb698b) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Manager closes the round | [545af5c03412…](https://stellar.expert/explorer/testnet/tx/545af5c03412de6ed166b520e1f4b40c2a00351c563781dc2cd2fb4909b75a2e) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Solver proposes the best settlement | [895ade2f9e54…](https://stellar.expert/explorer/testnet/tx/895ade2f9e54a11c8942ad1828cdb3833ca274318fa6ca98eb81851b9c0f0567) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Round finalized | [c6a17c4d42c5…](https://stellar.expert/explorer/testnet/tx/c6a17c4d42c5a3b07e7043b2f6317c5f2d8173c516ad1d02d717911eb909ec14) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000 | 0 |

## B4 — Funded advances unlock the rest

Two advances from a financier settle the invoices the solver had to leave.

- Expected: 46000 settled
- Obtained: balances: joinery 0, trader 0, haulier 15000, workshop 2000, wholesaler 0, financier 0; all or nothing 0, largest first 9000, solver 22000; all debts settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CD2MTWBXTRU6O6SLTIKNWYHNE7WOK6OQNY2WBIQZ3I6FA7WA2M3VTFDW), [token](https://stellar.expert/explorer/testnet/contract/CCGFZLP5KDAQZLQO5B2UEHGYC53PNGXKS3M2LAU7ZQD7RDYOU7SWV652)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| joinery deposits 10000 | [c1524aa2501c…](https://stellar.expert/explorer/testnet/tx/c1524aa2501cd61676700ecc9f3add0f112b376278da4ee697b18d6e902ed45f) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 0, financier 0 | 0 |
| wholesaler deposits 1000 | [5fc6236389e3…](https://stellar.expert/explorer/testnet/tx/5fc6236389e340f84e28fe627e9e8ec78e6d603f3eda58a3a6fcd4817f055e93) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| joinery records a debt of 9000 to wholesaler | [99d5a7964125…](https://stellar.expert/explorer/testnet/tx/99d5a7964125da63d23f35812331ec4e35b8e772bdb53d3576a7d35b9d0981d6) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| joinery records a debt of 6000 to trader | [05b454b2fb4c…](https://stellar.expert/explorer/testnet/tx/05b454b2fb4cc3cd78b2c3c2049421b054f58ae926830cef6ef303f8e1dae296) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| trader records a debt of 6000 to haulier | [8db0e33e8073…](https://stellar.expert/explorer/testnet/tx/8db0e33e80736387092fe550a4035ce899f4c32ed8050f9811600f43d1d093aa) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| haulier records a debt of 6000 to workshop | [66723e5f115c…](https://stellar.expert/explorer/testnet/tx/66723e5f115c56ab109bb621547487d37c2b8228e59d9829294e4024f9b90c43) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| workshop records a debt of 4000 to joinery | [2b6481434bb1…](https://stellar.expert/explorer/testnet/tx/2b6481434bb19e988d030ff42a25da6b25b30576fb7537e74525ab6568478ca8) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| wholesaler records a debt of 15000 to haulier | [3d2ed1305135…](https://stellar.expert/explorer/testnet/tx/3d2ed1305135ca803056025860391e1485cda9c2d89c031a24088284c4c3f3c1) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| Manager closes the round | [e5cbd23dfab7…](https://stellar.expert/explorer/testnet/tx/e5cbd23dfab71e009f321906aa1f0a0d182d279dec1974bb85a408beb223cb0c) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| Solver proposes the best settlement | [575dd5bec9a6…](https://stellar.expert/explorer/testnet/tx/575dd5bec9a6e98ebda967131a22e337bb1f6ad6c524db7749e43a42d3f48e43) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000, financier 0 | 0 |
| Round finalized | [a9558e1a1fd7…](https://stellar.expert/explorer/testnet/tx/a9558e1a1fd7f9a244da5630cc4f1734b5776cdb28e578743942415e39d240ed) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 0 |
| Financier offers 1000 to joinery | [43c2451481cd…](https://stellar.expert/explorer/testnet/tx/43c2451481cd56cdcb8fd4a7f6561b4c0371f4070fce0f5e96929f979edce952) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 1000 |
| joinery accepts the advance | [61033bdc3f76…](https://stellar.expert/explorer/testnet/tx/61033bdc3f7675000ba22265b4317f5b4b5f81990191c7cdea9076896c5441c2) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 1000 |
| Financier offers 5000 to wholesaler | [1c5bfcc31e68…](https://stellar.expert/explorer/testnet/tx/1c5bfcc31e689948be1d62f684d09614a8ce76b945c3e290b7a1926759eff91d) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 6000 |
| wholesaler accepts the advance | [dc1fd6b9235a…](https://stellar.expert/explorer/testnet/tx/dc1fd6b9235afc770145c376ba078cd82aa56a71c3a057d485286f4e5b1c3ffb) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000, financier 0 | 6000 |
| Round closed with the advances: everyone is solvent | [c61501ac9522…](https://stellar.expert/explorer/testnet/tx/c61501ac9522e408d8a5f3f2dd3dc634c230a961c952e671dd090d893fb1f3dd) | joinery 0, trader 0, haulier 15000, workshop 2000, wholesaler 0, financier 0 | 0 |

## B5 — Sale of an invoice

The supplier sells a 2000 invoice, due in 30 days, for 1900: he is paid before it is due.

- Expected: supplier paid before the due date
- Obtained: balances: haulier 0, workshop 1900, financier 2000; the invoice is due in 30 days; all debts settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CCJXWCDLX6NV2LQFH6YAM2KIOYN23F5ZDT7KFOZIFMKHYOLA3W4C6U72), [token](https://stellar.expert/explorer/testnet/contract/CCGK57GBQIW5CPNOFQRIN6PS5VMUXVOIIF3ELUUESI7PQAQV5FW2MD6U), [commerce](https://stellar.expert/explorer/testnet/contract/CAR54KFPL3CNYC4U3FVREIGLPJ6XWRIJ5K6NYFHBOC4X25OL5V6PPMXL)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Workshop offers a job of 2000, payable 30 days after approval | [05fbe9c17849…](https://stellar.expert/explorer/testnet/tx/05fbe9c1784900596902d2851733d7d3a9623d9357b80421dc5aaf045dfe4a78) | haulier 0, workshop 0, financier 0 | 0 |
| Haulier signs on credit, nothing locked | [ed0ce765b71d…](https://stellar.expert/explorer/testnet/tx/ed0ce765b71d35e1111fc14b485e9c109ee57c1c8387b0e043def2e0fcfd754e) | haulier 0, workshop 0, financier 0 | 0 |
| Workshop declares the work done | [2589b4b1ef86…](https://stellar.expert/explorer/testnet/tx/2589b4b1ef86dc1d2bdb8bac5728e0ef1d09f396f12c445bda871bbaa790300a) | haulier 0, workshop 0, financier 0 | 0 |
| Haulier accepts: the invoice of 2000 is recorded | [195aa6b52673…](https://stellar.expert/explorer/testnet/tx/195aa6b52673d0dceaa56a05e27f0c12a993c25a6ef08809c97c454782f073e7) | haulier 0, workshop 0, financier 0 | 0 |
| Workshop puts the invoice up for sale at 1900 | [00e27b5d35b0…](https://stellar.expert/explorer/testnet/tx/00e27b5d35b020a31356bec3c8f0b67a07331c6895b2a6ee900357360d194db5) | haulier 0, workshop 0, financier 0 | 0 |
| Financier buys it | [3e2264e22a29…](https://stellar.expert/explorer/testnet/tx/3e2264e22a294dde401a17ad4b1850e432bea8ba41c9a57cf48ff246af1258b3) | haulier 0, workshop 1900, financier 0 | 0 |
| haulier deposits 2000 | [85f96baa9d18…](https://stellar.expert/explorer/testnet/tx/85f96baa9d18b67d7558fbe4d40d3b57918484cc9124a43e7e8aa42b1faee8b4) | haulier 2000, workshop 1900, financier 0 | 0 |
| Round closed: the financier is paid | [2ad620e54038…](https://stellar.expert/explorer/testnet/tx/2ad620e54038976d8991663d21856cb46b731af2678d93f1e0377f499c1e5011) | haulier 0, workshop 1900, financier 2000 | 0 |

## B6 — Unpaid invoice and guarantee fund

The fund pays the creditor and suspends the debtor until he reimburses.

- Expected: creditor paid, debtor suspended
- Obtained: balances: trader 0, haulier 0, workshop 1000; 1200 in the guarantee fund
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDX3ISWVPHT4EJFYFKLXTPDVPEXEZAPTKGC5ND7KGXJ4RRZS772GIWRW), [token](https://stellar.expert/explorer/testnet/contract/CD5UWHCLU3Y3MT77H4I66FYDLFXYRR4VGLMXCELJG4ODA63G7RSOF2WA)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| workshop contributes 600 to the fund | [8ee30e8aaf00…](https://stellar.expert/explorer/testnet/tx/8ee30e8aaf00b092c3a2991f9fc586320d0bbc63c14ff44b0a173d0b6b73547d) | trader 0, haulier 0, workshop 0 | 0 |
| haulier contributes 600 to the fund | [87ab36ad16f4…](https://stellar.expert/explorer/testnet/tx/87ab36ad16f4d00431889f23a37084da2bbee74b70eedddc78fb898b2665b4b7) | trader 0, haulier 0, workshop 0 | 0 |
| trader records a debt of 1000 to workshop | [a33462bad80c…](https://stellar.expert/explorer/testnet/tx/a33462bad80c4c605d6aeb22b1389c2e33fbfae8ad0c27cef162bcc58f5c6c0f) | trader 0, haulier 0, workshop 0 | 0 |
| Workshop claims the unpaid invoice | [b4336c99743c…](https://stellar.expert/explorer/testnet/tx/b4336c99743c6425a50e4414370b5dcbaa9c27ad6cc73e4661ee0bad66294d8c) | trader 0, haulier 0, workshop 0 | 0 |
| Manager approves: the fund pays | [a3235b9705c9…](https://stellar.expert/explorer/testnet/tx/a3235b9705c97248ac3dab404a9f32b23f3674258671d186a1e03100182605ee) | trader 0, haulier 0, workshop 1000 | 0 |
| Trader reimburses the fund | [0251ce89e108…](https://stellar.expert/explorer/testnet/tx/0251ce89e108126d33f2b84167932ee7e56bf98ec9c554988d6e55fe23dad458) | trader 0, haulier 0, workshop 1000 | 0 |

## B7 — Impossible settlement proposed by a solver

A has 100 and owes 100 and 300: a proposal paying both is refused by the contract.

- Expected: refused by the contract; only what is payable is settled
- Obtained: balances: a 0, b 100, c 0; 1 invoice(s) still open; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CDXY4IBX5AZ6KW27FPWOYBQVL3Q4GCYZMQ25OLSIVBNRSUTYGSFAK6OU), [token](https://stellar.expert/explorer/testnet/contract/CD2GR6GT7RTJ7CO4IIHD2CB42UJHFDDGTOGTKNVVFMBCZOJ2CVXRQZME)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a deposits 100 | [898d6d112f83…](https://stellar.expert/explorer/testnet/tx/898d6d112f8359c0d12d102acf73573abf0d784962de53f682a0d092eedf7b9a) | a 100, b 0, c 0 | 0 |
| a records a debt of 100 to b | [1a51e2bcd647…](https://stellar.expert/explorer/testnet/tx/1a51e2bcd647f2c4c929f4f4fa81fac9aa496cb1e9c5b2ece2ac8e601120de97) | a 100, b 0, c 0 | 0 |
| a records a debt of 300 to c | [907d10b62354…](https://stellar.expert/explorer/testnet/tx/907d10b62354d3bf87beb4fb0a9fa7897299916f46022b21bfd4cdbe5dfd9c82) | a 100, b 0, c 0 | 0 |
| Manager closes the round | [95ece62e8ccb…](https://stellar.expert/explorer/testnet/tx/95ece62e8ccb61410e4919d4480a75d05d91d10d1c85e6bee523292f94f7a2fb) | a 100, b 0, c 0 | 0 |
| Refused: Solver proposes to pay both debts — This settlement would leave a participant unable to pay. | none | a 100, b 0, c 0 | 0 |
| Solver proposes what can be paid | [ee209982d48f…](https://stellar.expert/explorer/testnet/tx/ee209982d48fa13d5e2086b6c701aa1d63deb77091ff1cbd62bcc9e20f8ec39c) | a 100, b 0, c 0 | 0 |
| Round finalized | [9b432172a1ea…](https://stellar.expert/explorer/testnet/tx/9b432172a1ea38ad2b70165f92a7304dec279ffbd994cb17a23fe0f5567301d6) | a 0, b 100, c 0 | 0 |

## B8 — Two competing solvers

The better score replaces the other; coming back with the worse one is refused.

- Expected: the best score wins
- Obtained: balances: joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000; 2 invoice(s) still open; second solver recorded as winner; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CB3EJCLQKTAH3KSB3CJWYVZNI6S2LXTOYACPYBVFH2U2PRPIXODUC4OJ), [token](https://stellar.expert/explorer/testnet/contract/CC3N7R34RTDUP2E7Y7VYOQVJVAG5VX55UPKSLVDMUOHSXDL75Y7Y3YYQ)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| joinery deposits 10000 | [c5ba426f7436…](https://stellar.expert/explorer/testnet/tx/c5ba426f7436747afa638b1abf91007a379a6ff95bd7bba7571194cf8935763f) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 0 | 0 |
| wholesaler deposits 1000 | [3c2031f3b697…](https://stellar.expert/explorer/testnet/tx/3c2031f3b697d18ae600bd16f49bb4fed6bbe89868aca5a605932528bac98450) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| joinery records a debt of 9000 to wholesaler | [f4eee7961cb2…](https://stellar.expert/explorer/testnet/tx/f4eee7961cb28242859405fbfa9d62f692fa86f7c6a54ba9fff70e93bc87ae7a) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| joinery records a debt of 6000 to trader | [ea6d236bcd49…](https://stellar.expert/explorer/testnet/tx/ea6d236bcd491ded4efd93fcc27aa733033bb95a0395df60bfa4a7f6d491665b) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| trader records a debt of 6000 to haulier | [908ac086d6e7…](https://stellar.expert/explorer/testnet/tx/908ac086d6e744b13ca9917cf64800aee422d58781fd059966a99f8909479c6f) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| haulier records a debt of 6000 to workshop | [97a77b12bb45…](https://stellar.expert/explorer/testnet/tx/97a77b12bb454ef1fd849189c7177eef83b23773ab70952496849985fdc0fd7f) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| workshop records a debt of 4000 to joinery | [7858fd06f4eb…](https://stellar.expert/explorer/testnet/tx/7858fd06f4eb89739915b2c38d9f509ee0991a5b4d7bb4b24737a4e19facddcb) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| wholesaler records a debt of 15000 to haulier | [7233d3f3b88e…](https://stellar.expert/explorer/testnet/tx/7233d3f3b88e9f82e597ab75b838c314b4aac430f4ed4824211124a4379c8117) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Manager closes the round | [f395da2a475a…](https://stellar.expert/explorer/testnet/tx/f395da2a475ab762ceea91cceb80f4a178eea58f9887804635c086774da6cf57) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| First solver proposes largest first (9000) | [12a672c32a55…](https://stellar.expert/explorer/testnet/tx/12a672c32a55b3dd8469aa8c26a64e8deb22960219a21a676abcc37d77ba321a) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Second solver proposes the best (22000) | [2876f9929056…](https://stellar.expert/explorer/testnet/tx/2876f99290562e8f82fb3ff0cf5b45b260c11427699b494106f4f548d6b45d5f) | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Refused: First solver comes back with the worse proposal — Another proposal already settles at least as much. | none | joinery 10000, trader 0, haulier 0, workshop 0, wholesaler 1000 | 0 |
| Round finalized | [72c397415cf0…](https://stellar.expert/explorer/testnet/tx/72c397415cf03cd52b36f39d8ea8ccc74b334ec4e222b409a79a8a868b1f9e5e) | joinery 8000, trader 0, haulier 0, workshop 2000, wholesaler 1000 | 0 |

## B9 — No solver answers

Nothing is proposed during the window: nothing moves and the debts remain.

- Expected: nothing settled, debts remain
- Obtained: balances: a 100, b 0; 1 invoice(s) still open
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CB34I5INK2OATQZSVUMJVIHXN64BFP5NK2ULCJ32AZ5GS2US233EAQDP), [token](https://stellar.expert/explorer/testnet/contract/CD2QI63FYGYR5UURVB5PSQOUWYGXETEM5YGPGYPBPICGALFIVBY6KZSK)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a deposits 100 | [913f04219694…](https://stellar.expert/explorer/testnet/tx/913f04219694f6566cd06dc941e8086e2a34b7050dc0ca25fa4ea4506958c548) | a 100, b 0 | 0 |
| a records a debt of 300 to b | [5de884a7101b…](https://stellar.expert/explorer/testnet/tx/5de884a7101b5846369e76b2791f68fb1cec406937335ea29ffff21ad8334d4c) | a 100, b 0 | 0 |
| Manager closes the round | [fbc55f1af1d2…](https://stellar.expert/explorer/testnet/tx/fbc55f1af1d28ae2f20296ec9e03d70925eb89845f37887ad76d66454306eefc) | a 100, b 0 | 0 |
| Nobody proposed: a third party closes the round | [12f3c4c7cd6a…](https://stellar.expert/explorer/testnet/tx/12f3c4c7cd6a48b1430fbc099b5663db2eef5d6f1dd2407552d23ffbda4cc01a) | a 100, b 0 | 0 |

## B10 — Withdrawal during a settlement

A debtor of the open round cannot take his money out before it ends.

- Expected: refused to the debtor
- Obtained: balances: a 100, b 0; 1 invoice(s) still open; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAAJFR3GKKJJT7J2DYYIESGDHCJ6RJJJQM3TDALNX2WFBKPR5CGAVKAO), [token](https://stellar.expert/explorer/testnet/contract/CBFXM5N6V2ANSSPSQ4MI4MYMR25BKG7VGU75N2ZQYS24MFXSRCDYM2S2)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a deposits 100 | [3beaa5d47076…](https://stellar.expert/explorer/testnet/tx/3beaa5d470764b2f274dd730ef70c483678e816145fd4b37cf05d5e61071e342) | a 100, b 0 | 0 |
| a records a debt of 300 to b | [ace0de65345b…](https://stellar.expert/explorer/testnet/tx/ace0de65345ba087621ed57144922855c07408613b636bb8a70cda8ad0f39be7) | a 100, b 0 | 0 |
| Manager closes the round | [3d6f7b0a74a5…](https://stellar.expert/explorer/testnet/tx/3d6f7b0a74a550469af931e75dacae4fffdd7ea437999165531bf174b41fd099) | a 100, b 0 | 0 |
| Refused: A tries to withdraw during the round — These funds or debts are held by a clearing round in progress. | none | a 100, b 0 | 0 |
| Round finalized | [11f1fc65a35a…](https://stellar.expert/explorer/testnet/tx/11f1fc65a35a8533804651f4b3601b6436abaa7b5201f733fb6ffe904065c8be) | a 100, b 0 | 0 |

## B11 — Fake invoice made up by the creditor

Only the debtor can record a debt.

- Expected: impossible: only the debtor records it
- Obtained: balances: a 0, b 0; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBR4AKZ5YN3QS7YSVYRIUQBES5GRRG3DZ7TOW4SKMFTG4FLOZKCNWJX6), [token](https://stellar.expert/explorer/testnet/contract/CCNDO2Q72P2AQPKTJYBWFGWRR33XK4FYQ5U4OTHHXAHQFPQTXKC43IHN)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Refused: B records a debt of A, without A's signature — A required party did not sign, so the contract moves nobody's money. | [3ac716d1f89b…](https://stellar.expert/explorer/testnet/tx/3ac716d1f89b01ca546bad3fb4b8df6661ecfb62560caf182cabe9bb4dd55e7d) | a 0, b 0 | 0 |

## B12 — Excluded member with debts

An excluded member takes no new commitment but still settles what he owes.

- Expected: he settles his affairs, with no new commitments
- Obtained: balances: a 0, b 500; all debts settled; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CAZFPIXII332WBMLGNG4XA3A5JVN6JWURFNEFVMQJXDGAPHDL3H3CFOI), [token](https://stellar.expert/explorer/testnet/contract/CD7FSYBN6YT2RCJZIAHEAM5DEQFJB2VZ4GQWAXCT376IXIIMNOIKF2YU)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| a records a debt of 500 to b | [bf2ff9540958…](https://stellar.expert/explorer/testnet/tx/bf2ff954095811c415dfae3e4959527c70425f3f339e335e3746607995f4c427) | a 0, b 0 | 0 |
| Manager excludes A | [65a85dc5d104…](https://stellar.expert/explorer/testnet/tx/65a85dc5d104884930ae23474951960f825e3f828ecc99ed720e1f589d3e38de) | a 0, b 0 | 0 |
| Refused: A tries a new commitment — This account is not a member of the circle. | none | a 0, b 0 | 0 |
| a deposits 500 | [504de2684f2e…](https://stellar.expert/explorer/testnet/tx/504de2684f2ecade6fd2bf6e8c3b8e2565afd6c06d8540d115f276fe514f6cd6) | a 500, b 0 | 0 |
| Round closed: A's debt is paid | [223a98c92360…](https://stellar.expert/explorer/testnet/tx/223a98c92360b8ecdbc909c7e8d5f274d748cd48da59be970aa1690c12d767d3) | a 0, b 500 | 0 |

## L1 — From the building site to the supply chain

The validated work becomes a debt that nets with the artisan's own invoices: only the owner brings money. On credit the owner has locked nothing: if he does not pay, the guarantee fund and the payment record apply, not an escrow.

- Expected: 3,000 of invoices settled with 1,000: haulier paid, artisan and sawmill cleared
- Obtained: balances: owner 0, artisan 0, sawmill 0, haulier 1000; 3000 of invoices settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CA2BVIXVJW2Z3L6HGC7Z7S5IXWMP6CF5QH34QJQ7EFSOU5BLXU5BZHT5), [token](https://stellar.expert/explorer/testnet/contract/CCD73AFWHTQAA3OWPCB253LRUGTUAFVDWHJHJOM32WK6DJVHLHKXMKSV), [commerce](https://stellar.expert/explorer/testnet/contract/CA3VI2JK3XG3WKGUEEHFCLWUXUAIZ6IBGHEUC7XM6MFQ2CL2GJVAQ75I)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Work order on credit: artisan proposes 1000, bond 0 | [b64f793ca5b4…](https://stellar.expert/explorer/testnet/tx/b64f793ca5b4bb38ade8641de2310bb45eaa2378d7452e012febba169e150b08) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: owner signs on credit, nothing locked | [e5bafcb910de…](https://stellar.expert/explorer/testnet/tx/e5bafcb910debd4643b32a383873ac6eeb14a3e7d83c5dbf9a15fc21cc50f530) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: artisan declares the work done | [02913b1d198b…](https://stellar.expert/explorer/testnet/tx/02913b1d198b712ae28ec381992a56c55efdca4226cbd492bd97b246ef5b629f) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Foreman validates | [062c77ebca3a…](https://stellar.expert/explorer/testnet/tx/062c77ebca3a82d458f45d9a3df1e2c0fa062ce001da5610549227e080a04715) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| artisan records a debt of 1000 to sawmill | [dae5a24b1ffd…](https://stellar.expert/explorer/testnet/tx/dae5a24b1ffd13abb181918032a21382ab81148e85d01604973d6b46348d9578) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| sawmill records a debt of 1000 to haulier | [70416ba887cc…](https://stellar.expert/explorer/testnet/tx/70416ba887cc11cf5824b53e7e3be90fada230a4b16c7f8ad088463dc1b027ad) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Owner deposits 1000 | [91b23e935e32…](https://stellar.expert/explorer/testnet/tx/91b23e935e3272039d347198d52c9444cf4ccd475d757be6191b3149a3828f88) | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |
| Netting round: everyone is solvent | [03eb02f0349b…](https://stellar.expert/explorer/testnet/tx/03eb02f0349b2ea2dbf99100159139fbe62861276acac022fe4f342c13c68b62) | owner 0, artisan 0, sawmill 0, haulier 1000 | 0 |

## L2 — The loop closes

The haulier also owes the owner 1000 on another job: the loop needs no money at all. On credit the owner has locked nothing: if he does not pay, the guarantee fund and the payment record apply, not an escrow.

- Expected: 4,000 settled with 0
- Obtained: balances: owner 0, artisan 0, sawmill 0, haulier 0; 4000 of invoices settled
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBJLFXZPIZYBGRTRDKNZT3SS4DWLDH4SLWTNHFPR3SOCSV4CRCT2DHMP), [token](https://stellar.expert/explorer/testnet/contract/CCY3D5JITUKBAOIOAS25SGT7AJSHIUSGMWICWJYLCEGSVOZH5DXXYIP7), [commerce](https://stellar.expert/explorer/testnet/contract/CD5SWWVEJXSY5CZSYIEOZJEFQCLW22VRFJFIKZKTNNVBEAE4G4WT244N)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Work order on credit: artisan proposes 1000, bond 0 | [bc6fa7b6cc4f…](https://stellar.expert/explorer/testnet/tx/bc6fa7b6cc4f7cf02c46164e48261831bcc491d7f1b67918eb54f956323a051c) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: owner signs on credit, nothing locked | [75305a577dfa…](https://stellar.expert/explorer/testnet/tx/75305a577dfa0accaaa68169fa62dc7701248d690817a5fce305714d06ee24be) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: artisan declares the work done | [a3969445d654…](https://stellar.expert/explorer/testnet/tx/a3969445d654eafb1d1298e5a460136928ff498708d704da5d2561071981dcd1) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Foreman validates | [0b181bd6822c…](https://stellar.expert/explorer/testnet/tx/0b181bd6822c526dd5ccc1e0eb7c510ca59e2b6010ee66c14c630e17a176e11d) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| artisan records a debt of 1000 to sawmill | [1cdc19447c1e…](https://stellar.expert/explorer/testnet/tx/1cdc19447c1e2e9b203081d0bd373e8eb097b366b88af3619693a8379e1e7aee) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| sawmill records a debt of 1000 to haulier | [c0395746be6e…](https://stellar.expert/explorer/testnet/tx/c0395746be6e0f3dc98b374970c70d6cff3f8fe82f5a6a980271f0cc5ce3da06) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| haulier records a debt of 1000 to owner | [9f4879bbab9a…](https://stellar.expert/explorer/testnet/tx/9f4879bbab9a3d49a3150bc4d52119c11de862e7a669afb86395f5177b0c9c6a) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Netting round: the loop cancels out | [2297efa27cb3…](https://stellar.expert/explorer/testnet/tx/2297efa27cb32dba96945664e8e40635133c706445ae120365cbe1f0a8b90964) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |

## L3 — Work refused

The foreman refuses: no debt is created for the work, so the chain behind the artisan is not paid and its debts remain. On credit the owner has locked nothing: if he does not pay, the guarantee fund and the payment record apply, not an escrow.

- Expected: no debt for the work; the chain is not paid, the other debts remain
- Obtained: balances: owner 1000, artisan 0, sawmill 0, haulier 0; 2 invoice(s) still open; 1 refusal(s) as expected
- Result: passed
- Circle: [core](https://stellar.expert/explorer/testnet/contract/CBFQ5RYRAH2RFPTSGQZAEI3HPEOQAFUN5AAOMORLSO57RRLZ4LSEZWVD), [token](https://stellar.expert/explorer/testnet/contract/CBX64W4VDWGW7J5LBJKIK76UU2IISEVPOFRKGHGHGXXA37GRD7HPWVAG), [commerce](https://stellar.expert/explorer/testnet/contract/CCFOQANB3U2G6GJYVJJTZ5SJU7SYXLYBDJRKTU3ZJYATJBY4M56TZFKR)

| Step | Transaction | Balances after | Locked |
|---|---|---|---|
| Work order on credit: artisan proposes 1000, bond 0 | [4fd6aacd1f1e…](https://stellar.expert/explorer/testnet/tx/4fd6aacd1f1e52292b4228846b19e89e9ff97e9f23dbc1d7c4b20fe2c448b3a2) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: owner signs on credit, nothing locked | [2d5149663d71…](https://stellar.expert/explorer/testnet/tx/2d5149663d7161ec39b6184c4673eb0d1cffe098566b7857a307719f23bd453f) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Work order on credit: artisan declares the work done | [803c1cd1b439…](https://stellar.expert/explorer/testnet/tx/803c1cd1b439e59b3f370e4c0716ed07e860c882a7a3ef94c355ab4c5353b5e0) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Foreman refuses the work | [4e66f0b5456b…](https://stellar.expert/explorer/testnet/tx/4e66f0b5456b825742f93d79c7aa714d37b991ecc6b942cb31f46fbf7268e884) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| artisan records a debt of 1000 to sawmill | [8e07096ff54a…](https://stellar.expert/explorer/testnet/tx/8e07096ff54a29a434e099db60b697416f236da382cce80a17c11acebe6295c5) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| sawmill records a debt of 1000 to haulier | [7fa2abaa0e5f…](https://stellar.expert/explorer/testnet/tx/7fa2abaa0e5ff9603dc13c41e7ce11dff17194c21859ec855da4f999d34f02c3) | owner 0, artisan 0, sawmill 0, haulier 0 | 0 |
| Owner deposits 1000 | [ad6fbe90dcbd…](https://stellar.expert/explorer/testnet/tx/ad6fbe90dcbd7eee431de729f887bfa8a0fc089c89bd7a12f070b0fafdb060c1) | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |
| Netting round opened: nobody in the chain can pay | [d7d5386663c2…](https://stellar.expert/explorer/testnet/tx/d7d5386663c2fef90edf469a4620078b7e5b7fc28e021150f87fbc5527ba3f36) | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |
| Refused: A solver tries to settle the chain anyway — This settlement would leave a participant unable to pay. | none | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |
| Round finalized: nothing settled | [ccc68d940af3…](https://stellar.expert/explorer/testnet/tx/ccc68d940af3f56305c67c5a3437826e8ed14a0a8c48d71e60be9544b0dca1e4) | owner 1000, artisan 0, sawmill 0, haulier 0 | 0 |

