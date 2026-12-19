# LEVELS.md: Robo Pak Abu level content

> **Generated** from the level data that produced `levels/*.json`. The JSON files are the source of truth the app loads; this document is the readable version for reviewers, translators and facilitators. If you change a level, change its JSON file and keep this document in step.

All 16 levels were checked against a reference model of the game, in Python 3.13 and in Pyodide 314.0.8 (the Python the game runs): every **solution** passes, every **wrong sample** fails with the reason listed, every **bonus solution** passes the bonus, and no **starter code** passes by itself.

## How levels work

- **Timing.** Each 60-minute session has about 45 minutes of play (TEACHING-MATERIALS.md). Level estimates add up to exactly 45 minutes per session.
- **Stars.** Three separate stars per level, each kept once earned on any run: ★ **Passed** (all checks pass in every scenario), ★ **Short code** (passed with non-empty, non-comment lines ≤ the line target), ★ **Bonus** (passed the checks plus the bonus checks). This refines SDD §6.3 so a student can earn all three.
- **Scenarios.** Each level runs the student's code once per scenario with a fresh world. Several scenarios stop hard-coded answers (for example level 13 uses two rows with different ripe counts).
- **Feedback order.** A Python error in any scenario is shown first. Otherwise the first failing check, in the order listed, is shown with its scenario label.
- **Facilitator PIN unlocks** (TEACHING-MATERIALS.md): a student who has not reached level 5 by the start of Session 2 is unlocked to level 8; one who has not reached level 11 by the start of Session 3 is unlocked to level 14.

## Extensions to SDD §6.3 and §7.5

These are used by the levels below and must be implemented by `robo.py` and the checker:

| Kind | Name | Meaning |
|---|---|---|
| Setup field | `start` | Robo's starting position. `0` = at tree 1; `-1` = at the gate, so the first `move()` reaches tree 1 |
| Setup field | `tank` | Litres returned by `tank_level()` |
| Setup field | `customers` | Money of each customer, in queue order, returned by `next_customer()`; `0` once the queue is empty |
| Game function | `tank_level()` | Returns the scenario's `tank` (levels 14) |
| Game function | `serve(item, qty)` | Item `"durian"` (RM15) added; a serve is "bad" if the last customer's money < price × qty |
| Check rule | `changes_equal(values)` | The amounts passed to `give_change()` equal `values`, in order (±0.001) |
| Check rule | `stdout_not_empty` | Anything other than whitespace was printed (level 1: empty `print("")` gets its own reason) |
| Check rule | `no_bad_sales` | No `serve` to a customer who could not pay |
| Check rule | `no_missed_sales(price)` | Every customer whose money is at least `price` is served (ok) before the next `next_customer()` call or the end of the run, **while Robo still has stock** (successful picks minus successful serves is above 0). Catches `money > 15` when a customer has exactly RM15, but never blames a correct program that calls more customers than it has durian |
| Check rule | `code_contains(pattern, flags?)` | Now matches the code with `# comments` removed (a `#` inside quotes is kept), so `# use range(5)` is not code. Optional `flags` (`m`, `i`) |
| Check rule | `code_not_contains(pattern, flags?)` | The opposite: fails when the (comment-free) code matches. Level 13 uses it for a bare `count + 1` line that stores nothing |
| Check rule | `range_iterations(action, equals)` | Behavioural loop check. Passes when the run did `action` exactly `equals` times; otherwise it fails only if the first literal `range(...)` in the code (one, two or three whole-number arguments) does not run `equals` times. `range(0, 5)`, `range(n)` and a list therefore never get the range message; their wrong counts fall through to the next check |
| Check rule | `serve_item(item)` | Every `serve()` names `item` as text (case-insensitive), so `serve(durian, 1)` with the number is caught |
| Check option | `var_equals(..., ignoreCase)` | Case-insensitive, trimmed text comparison |
| Level field | `reasons` | Per-level reason messages `{key: {en, ms}}` shown when a check fails |
| Level field | `bonusSolution`, `checkpoint` | Reference bonus answer (tests, presenter panel); checkpoint levels prompt a backup save |
| Error | `RowEnd` | `move()` past the last tree. Message: "Robo can't walk past the last tree. If you're using a loop, check that it stops." |
| Error | `NotAtTree` | A tree action while Robo is at the gate. Message: "Robo is at the gate. Use `move()` to walk to a tree first." |
| Behaviour | picked or thrown tree | `check()` returns `"empty"` and `is_ripe()` returns `False` afterwards |

**Badges (FR-25).** A badge is earned when all its levels are passed and is kept once earned (`src/store/badges.js`): Print 1 · Variables 2 · Data Types 3 · Arithmetic 4–5 · Comparison 6 · If/Else 8–10 · For Loop 11–13 · While Loop 14–15 · Problem Solver 7, 13, 16. This follows each level's `concept` plus the checkpoints and capstone, and matches the Figma passed dialog ("Pass level 13 to earn the For Loop badge").

## Overview

**World vs map group.** The `world` field of a level file chooses the scene that is drawn (Gerai stall, Dusun orchard or Pasar), so levels 14 and 15 are `dusun`: Robo waters and picks in the orchard. The world map groups levels by `levels/index.json`, where 14-16 sit together under "Hari Pasar". The two are deliberately different; the level header shows the scene name (Dusun) and the map shows the group.

| # | Title | World | Concept | Min | Line target | Scenarios |
|---|---|---|---|---|---|---|
| 1 | The signboard | gerai | print | 4 | 1 | 1 |
| 2 | Price and stock | gerai | variables | 6 | 4 | 1 |
| 3 | The menu card | gerai | datatypes | 6 | 4 | 1 |
| 4 | The bill | gerai | arithmetic | 6 | 4 | 1 |
| 5 | Boxes and change | gerai | arithmetic | 8 | 8 | 1 |
| 6 | Enough money? | gerai | comparison | 6 | 4 | 3 |
| 7 | Lunch rush | gerai | checkpoint | 9 | 10 | 2 |
| 8 | Only the ripe one | dusun | if | 6 | 2 | 2 |
| 9 | Pick or wait | dusun | if | 6 | 4 | 2 |
| 10 | Ripe, raw or rotten | dusun | if | 8 | 7 | 3 |
| 11 | Water the row | dusun | for | 7 | 3 | 1 |
| 12 | Only the ripe ones | dusun | for | 9 | 4 | 2 |
| 13 | Count the harvest | dusun | checkpoint | 9 | 8 | 2 |
| 14 | Water until empty | dusun | while | 10 | 6 | 2 |
| 15 | Fill the basket | dusun | while | 10 | 6 | 2 |
| 16 | Hari Pasar | pasar | capstone | 25 | 14 | 2 |

---

## Session 1 · Gerai Pak Abu (levels 1–7)

### Level 1 · The signboard / Papan tanda

World **gerai** · concept **print** · 4 min · line target 1 · API: `print()`

**Story.** Pak Abu is opening his nasi lemak stall this morning, but the signboard is blank!  
*BM:* Pak Abu nak buka gerai nasi lemak pagi ini, tapi papan tandanya masih kosong!

**Task.** Use `print()` to show this sign, copied exactly: Nasi Lemak RM3 (no space in RM3).  
*BM:* Guna `print()` untuk paparkan papan tanda ini tepat-tepat: Nasi Lemak RM3. Salin tepat-tepat: Nasi Lemak RM3 (tiada jarak dalam RM3).

**Starter code**

```python
# Make Robo show the sign
print("")
```

**Solution**

```python
print("Nasi Lemak RM3")
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `default` | The stall / Gerai | `{}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `stdout_not_empty` | all | `sign_empty` |
| `stdout_contains(text="Nasi Lemak RM3", ignoreCase=true)` | all | `sign_missing` |

**Bonus.** Add a second line that says: Open now!  
*BM:* Tambah baris kedua: Open now!

| Check | Scenario | Reason key |
|---|---|---|
| `stdout_contains(text="Open now", ignoreCase=true)` | all | `bonus_open` |

Bonus solution:

```python
print("Nasi Lemak RM3")
print("Open now!")
```

**Hints**

1. Text goes inside quotes, "like this".
   *BM:* Teks diletak dalam tanda petik, "macam ini".
2. Type the sign between the two quotes inside `print( )`.
   *BM:* Taip papan tanda di antara dua tanda petik dalam `print( )`.
3. Try: `print("Nasi Lemak RM3")`
   *BM:* Cuba: `print("Nasi Lemak RM3")`

**Wrong samples** (must fail as shown)

- Expect **SyntaxError**:

  ```python
  print(Nasi Lemak RM3)
  ```

- Expect **NameError**:

  ```python
  Print("Nasi Lemak RM3")
  ```

- Expect **sign_missing**:

  ```python
  print("Nasi Lemak RM 3")
  ```

- Expect **sign_empty**:

  ```python
  print("")
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `sign_empty` | Robo printed nothing. Put the sign between the quotes: print("..."). | Robo tak print apa-apa. Letak teks papan tanda di antara tanda petik: print("..."). |
| `sign_missing` | The sign doesn't say Nasi Lemak RM3 yet. Check the spelling and the spaces: RM3 has no space in it. | Papan tanda belum tulis Nasi Lemak RM3. Semak ejaan dan jarak: RM3 tiada jarak di tengah. |
| `bonus_open` | Add another print line for: Open now! | Tambah satu lagi baris print untuk: Open now! |

### Level 2 · Price and stock / Harga dan stok

World **gerai** · concept **variables** · 6 min · line target 4 · API: `print()`

**Story.** Pak Abu wants Robo to remember two numbers: a plate costs RM3 and there are 20 plates today.  
*BM:* Pak Abu nak Robo ingat dua nombor: sepinggan RM3 dan ada 20 pinggan hari ini.

**Task.** Store 3 in the variable `price` and 20 in the variable `stock`. Then print both.  
*BM:* Simpan 3 dalam pemboleh ubah `price` dan 20 dalam `stock`. Kemudian print kedua-duanya.

**Starter code**

```python
# Store the price and the stock
price = 0
stock = 0
print(price)
print(stock)
```

**Solution**

```python
price = 3
stock = 20
print(price)
print(stock)
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `default` | The stall / Gerai | `{}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `var_type(name="price", type="int")` | all | `price_not_number` |
| `var_equals(name="price", value=3)` | all | `price_wrong` |
| `var_type(name="stock", type="int")` | all | `stock_not_number` |
| `var_equals(name="stock", value=20)` | all | `stock_wrong` |
| `stdout_contains(text="3")` | all | `print_price` |
| `stdout_contains(text="20")` | all | `print_both` |

**Bonus.** Add a variable `owner` that holds the text "Pak Abu" and print it.  
*BM:* Tambah pemboleh ubah `owner` yang simpan teks "Pak Abu" dan print.

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="owner", value="Pak Abu")` | all | `bonus_owner` |

Bonus solution:

```python
price = 3
stock = 20
owner = "Pak Abu"
print(price)
print(stock)
print(owner)
```

**Hints**

1. A variable is a labelled box: `name = value`.
   *BM:* Pemboleh ubah ialah kotak berlabel: `nama = nilai`.
2. Change the 0 after `price =` to 3, and the 0 after `stock =` to 20.
   *BM:* Tukar 0 selepas `price =` kepada 3, dan 0 selepas `stock =` kepada 20.
3. Try:
   ```
   price = 3
   stock = 20
   print(price)
   print(stock)
   ```
   *BM:* Cuba:
   ```
   price = 3
   stock = 20
   print(price)
   print(stock)
   ```

**Wrong samples** (must fail as shown)

- Expect **SyntaxError**:

  ```python
  3 = price
  stock = 20
  ```

- Expect **stock_wrong**:

  ```python
  price = 3
  stock = 2
  print(price)
  print(stock)
  ```

- Expect **price_not_number** (a number in quotes is text): `price = "3"`, then the rest of the solution.
- Expect **stock_not_number**: `stock = "20"`, then the rest of the solution.
- Expect **print_price** (the word is printed, not the variable): `print("price")` and `print("stock")` after the two assignments.
- Expect **print_both**: `print(price)` then `print("stock")`; or only `print(price)`.

**Reason messages**

| Key | English | BM |
|---|---|---|
| `price_not_number` | `price` should be the number 3. A number inside quotes is text, so write 3 without quotes. | `price` sepatutnya nombor 3. Nombor dalam tanda petik jadi teks, jadi tulis 3 tanpa tanda petik. |
| `price_wrong` | `price` should be 3. | `price` sepatutnya 3. |
| `stock_not_number` | `stock` should be the number 20. A number inside quotes is text, so write 20 without quotes. | `stock` sepatutnya nombor 20. Nombor dalam tanda petik jadi teks, jadi tulis 20 tanpa tanda petik. |
| `print_price` | Robo did not show the number 3. `print("price")` shows the word. Take the quotes off to show what `price` holds: `print(price)`. | Robo tak tunjuk nombor 3. `print("price")` tunjuk perkataan. Buang tanda petik untuk tunjuk isi `price`: `print(price)`. |
| `stock_wrong` | `stock` should be 20. | `stock` sepatutnya 20. |
| `print_both` | Robo did not show the number 20. Print `stock` without quotes: `print(stock)`. | Robo tak tunjuk nombor 20. Print `stock` tanpa tanda petik: `print(stock)`. |
| `bonus_owner` | Make `owner = "Pak Abu"` (text needs quotes). | Buat `owner = "Pak Abu"` (teks perlu tanda petik). |

### Level 3 · The menu card / Kad menu

World **gerai** · concept **datatypes** · 6 min · line target 4 · API: `print()`, `type()`

**Story.** The menu card needs three kinds of values: a name, a price with cents, and whether it is available today.  
*BM:* Kad menu perlukan tiga jenis nilai: nama, harga dengan sen, dan sama ada ada hari ini.

**Task.** Fill the card for teh tarik: `dish` is the text "Teh Tarik", `price` is the decimal 1.50, `available` is `True`. (Python shows 1.50 as 1.5. That is fine.)  
*BM:* Isi kad untuk teh tarik: `dish` ialah teks "Teh Tarik", `price` ialah perpuluhan 1.50, `available` ialah `True`. (Python tunjuk 1.50 sebagai 1.5. Itu tak mengapa.)

**Starter code**

```python
dish = "?"
price = 0
available = False
print(dish, price, available)
```

**Solution**

```python
dish = "Teh Tarik"
price = 1.50
available = True
print(dish, price, available)
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `default` | The stall / Gerai | `{}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `var_type(name="dish", type="str")` | all | `dish_not_text` |
| `var_equals(name="dish", value="Teh Tarik", ignoreCase=true)` | all | `dish_wrong` |
| `var_type(name="price", type="float")` | all | `price_not_decimal` |
| `var_equals(name="price", value=1.5)` | all | `price_wrong` |
| `var_type(name="available", type="bool")` | all | `available_not_bool` |
| `var_equals(name="available", value=true)` | all | `available_wrong` |

**Bonus.** Also print `type(price)` to see what kind of value it is.  
*BM:* Print juga `type(price)` untuk lihat jenis nilainya.

| Check | Scenario | Reason key |
|---|---|---|
| `stdout_contains(text="<class 'float'>")` | all | `bonus_type` |

Bonus solution:

```python
dish = "Teh Tarik"
price = 1.50
available = True
print(dish, price, available)
print(type(price))
```

**Hints**

1. Text needs quotes. A number with a dot, like 1.50, is a decimal (float).
   *BM:* Teks perlu tanda petik. Nombor bertitik seperti 1.50 ialah perpuluhan (float).
2. `True` and `False` start with a capital letter and have no quotes.
   *BM:* `True` dan `False` bermula dengan huruf besar dan tiada tanda petik.
3. Try:
   ```
   dish = "Teh Tarik"
   price = 1.50
   available = True
   print(dish, price, available)
   ```
   *BM:* Cuba:
   ```
   dish = "Teh Tarik"
   price = 1.50
   available = True
   print(dish, price, available)
   ```

**Wrong samples** (must fail as shown)

- Expect **price_not_decimal**:

  ```python
  dish = "Teh Tarik"
  price = "1.50"
  available = True
  ```

- Expect **NameError**:

  ```python
  dish = "Teh Tarik"
  price = 1.50
  available = true
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `dish_not_text` | `dish` should be text, so put it in quotes. | `dish` sepatutnya teks, jadi letak dalam tanda petik. |
| `dish_wrong` | `dish` should be "Teh Tarik". | `dish` sepatutnya "Teh Tarik". |
| `price_not_decimal` | `price` should be a number with a dot, like 1.50. Use a dot, not a comma, and no quotes. | `price` sepatutnya nombor bertitik seperti 1.50. Guna titik, bukan koma, dan tanpa tanda petik. |
| `price_wrong` | `price` should be 1.50. | `price` sepatutnya 1.50. |
| `available_not_bool` | `available` should be `True` or `False`, with no quotes. | `available` sepatutnya `True` atau `False`, tanpa tanda petik. |
| `available_wrong` | Teh tarik is available today, so `available` should be `True`. | Teh tarik ada hari ini, jadi `available` sepatutnya `True`. |
| `bonus_type` | Add `print(type(price))`. | Tambah `print(type(price))`. |

### Level 4 · The bill / Bil

World **gerai** · concept **arithmetic** · 6 min · line target 4 · API: `print()`

**Story.** A customer orders 2 nasi lemak and 1 teh tarik. How much is the bill?  
*BM:* Seorang pelanggan pesan 2 nasi lemak dan 1 teh tarik. Berapa bilnya?

**Task.** Work out `total` using the prices and `*` and `+`, then print it. Python shows RM7.50 as 7.5. That is fine.  
*BM:* Kira `total` guna harga serta `*` dan `+`, kemudian print. Python tunjuk RM7.50 sebagai 7.5. Itu tak mengapa.

**Starter code**

```python
nasi_lemak = 3.00
teh_tarik = 1.50
total = 0
print(total)
```

**Solution**

```python
nasi_lemak = 3.00
teh_tarik = 1.50
total = nasi_lemak * 2 + teh_tarik
print(total)
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `default` | The stall / Gerai | `{}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="total", value=7.5)` | all | `total_wrong` |
| `code_contains(pattern="\\*")` | all | `use_times` |
| `stdout_contains(text="7.5")` | all | `print_total` |
| `code_contains("nasi_lemak =" and "teh_tarik =")` | all | `keep_prices` |

**Bonus.** Pak Abu gives 10% off. Make `discount_total` equal to 90% of `total`.  
*BM:* Pak Abu beri diskaun 10%. Buat `discount_total` sama dengan 90% daripada `total`.

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="discount_total", value=6.75)` | all | `bonus_discount` |

Bonus solution:

```python
nasi_lemak = 3.00
teh_tarik = 1.50
total = nasi_lemak * 2 + teh_tarik
discount_total = total * 0.9
print(total, discount_total)
```

**Hints**

1. `*` means times and `+` means plus.
   *BM:* `*` bermaksud darab dan `+` bermaksud tambah.
2. 2 plates of nasi lemak is `nasi_lemak * 2`.
   *BM:* 2 pinggan nasi lemak ialah `nasi_lemak * 2`.
3. The whole program:
   ```
   nasi_lemak = 3.00
   teh_tarik = 1.50
   total = nasi_lemak * 2 + teh_tarik
   print(total)
   ```
   *BM:* Kod penuh:
   ```
   nasi_lemak = 3.00
   teh_tarik = 1.50
   total = nasi_lemak * 2 + teh_tarik
   print(total)
   ```

**Wrong samples** (must fail as shown)

- Expect **total_wrong**:

  ```python
  nasi_lemak = 3.00
  teh_tarik = 1.50
  total = nasi_lemak + teh_tarik
  print(total)
  ```

- Expect **SyntaxError**:

  ```python
  nasi_lemak = 3.00
  teh_tarik = 1.50
  total = nasi_lemak x 2 + teh_tarik
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `total_wrong` | The bill should be RM7.50. Did you count 2 plates of nasi lemak? | Bil sepatutnya RM7.50. Sudah kira 2 pinggan nasi lemak? |
| `use_times` | Use `*` to work out 2 plates, instead of typing the answer. | Guna `*` untuk kira 2 pinggan, jangan taip jawapan terus. |
| `keep_prices` | Keep the two price lines from the starter: `nasi_lemak = 3.00` and `teh_tarik = 1.50`. | Kekalkan dua baris harga dari kod permulaan: `nasi_lemak = 3.00` dan `teh_tarik = 1.50`. |
| `print_total` | Robo did not show 7.5. Print `total` without quotes: `print(total)`. | Robo tak tunjuk 7.5. Print `total` tanpa tanda petik: `print(total)`. |
| `bonus_discount` | 90% of total is `total * 0.9`. | 90% daripada total ialah `total * 0.9`. |

### Level 5 · Boxes and change / Kotak dan baki

World **gerai** · concept **arithmetic** · 8 min · line target 8 · API: `print()`

**Story.** Pak Abu packs 23 kuih into boxes of 6. Then a customer pays RM10 for a RM7.50 bill.  
*BM:* Pak Abu bungkus 23 kuih dalam kotak berisi 6. Lepas itu pelanggan bayar RM10 untuk bil RM7.50.

**Task.** Work out three things. `boxes`: the full boxes, use `//`. `left`: the kuih left over, use `%`. `change`: paid minus bill, use `-`. Python shows RM2.50 as 2.5.  
*BM:* Kira tiga benda. `boxes`: kotak penuh, guna `//`. `left`: kuih yang berbaki, guna `%`. `change`: bayaran tolak bil, guna `-`. Python tunjuk RM2.50 sebagai 2.5.

**Starter code**

```python
kuih = 23
per_box = 6
boxes = 0
left = 0
paid = 10
bill = 7.50
change = 0
print(boxes, left, change)
```

**Solution**

```python
kuih = 23
per_box = 6
boxes = kuih // per_box
left = kuih % per_box
paid = 10
bill = 7.50
change = paid - bill
print(boxes, left, change)
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `default` | The stall / Gerai | `{}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="boxes", value=3)` | all | `boxes_wrong` |
| `var_equals(name="left", value=5)` | all | `left_wrong` |
| `var_equals(name="change", value=2.5)` | all | `change_wrong` |
| `code_contains(pattern="//")` | all | `use_floor_div` |
| `code_contains(pattern="%")` | all | `use_mod` |

**Bonus.** How many more kuih would fill one more box? Store it in `need`.  
*BM:* Berapa kuih lagi untuk penuhkan satu kotak lagi? Simpan dalam `need`.

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="need", value=1)` | all | `bonus_need` |

Bonus solution:

```python
kuih = 23
per_box = 6
boxes = kuih // per_box
left = kuih % per_box
need = per_box - left
paid = 10
bill = 7.50
change = paid - bill
print(boxes, left, change, need)
```

**Hints**

1. `//` divides and keeps only the whole number: `23 // 6` is 3.
   *BM:* `//` bahagi dan simpan nombor bulat sahaja: `23 // 6` ialah 3.
2. `%` gives what is left over: `23 % 6` is 5. Change is what was paid minus the bill.
   *BM:* `%` beri bakinya: `23 % 6` ialah 5. Baki duit ialah bayaran tolak bil.
3. The whole program:
   ```
   kuih = 23
   per_box = 6
   boxes = kuih // per_box
   left = kuih % per_box
   paid = 10
   bill = 7.50
   change = paid - bill
   print(boxes, left, change)
   ```
   *BM:* Kod penuh:
   ```
   kuih = 23
   per_box = 6
   boxes = kuih // per_box
   left = kuih % per_box
   paid = 10
   bill = 7.50
   change = paid - bill
   print(boxes, left, change)
   ```

**Wrong samples** (must fail as shown)

- Expect **boxes_wrong**:

  ```python
  kuih = 23
  per_box = 6
  boxes = kuih / per_box
  left = kuih % per_box
  change = 10 - 7.50
  ```

- Expect **change_wrong**:

  ```python
  kuih = 23
  per_box = 6
  boxes = kuih // per_box
  left = kuih % per_box
  paid = 10
  bill = 7.50
  change = bill - paid
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `boxes_wrong` | `boxes` should be 3 full boxes. `/` gives 3.83, so use `//`. | `boxes` sepatutnya 3 kotak penuh. `/` beri 3.83, jadi guna `//`. |
| `left_wrong` | 5 kuih should be left over. Use `%`. | 5 kuih sepatutnya berbaki. Guna `%`. |
| `change_wrong` | The change should be RM2.50: what was paid minus the bill. | Baki sepatutnya RM2.50: bayaran tolak bil. |
| `use_floor_div` | Work out `boxes` with `//`. | Kira `boxes` dengan `//`. |
| `use_mod` | Work out `left` with `%`. | Kira `left` dengan `%`. |
| `bonus_need` | One more box needs `per_box - left` kuih. | Satu kotak lagi perlukan `per_box - left` kuih. |

### Level 6 · Enough money? / Cukup duit?

World **gerai** · concept **comparison** · 6 min · line target 4 · API: `print()`, `next_customer()`

**Story.** Before Robo serves, he must check: does the customer have enough money for the RM7.50 bill?  
*BM:* Sebelum hidang, Robo kena semak: cukupkah duit pelanggan untuk bil RM7.50?

**Task.** Make `enough` True when `money` is at least `bill`, using a comparison.  
*BM:* Buat `enough` jadi True bila `money` sekurang-kurangnya `bill`, guna perbandingan.

**Starter code**

```python
money = next_customer()
bill = 7.50
enough = False
print(enough)
```

**Solution**

```python
money = next_customer()
bill = 7.50
enough = money >= bill
print(enough)
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `rich` | Customer with RM10 / Pelanggan ada RM10 | `{"customers": [10]}` |
| `short` | Customer with RM5 / Pelanggan ada RM5 | `{"customers": [5]}` |
| `exact` | Customer with exactly RM7.50 / Pelanggan ada tepat RM7.50 | `{"customers": [7.5]}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="enough", value=true)` | rich | `rich_false` |
| `var_equals(name="enough", value=false)` | short | `short_true` |
| `var_equals(name="enough", value=true)` | exact | `exact_false` |
| `code_contains(pattern="[<>]=?\|==")` | all | `use_compare` |

**Bonus.** Also make `same` True only when the money is exactly the bill.  
*BM:* Buat juga `same` jadi True hanya bila duit tepat sama dengan bil.

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="same", value=true)` | exact | `bonus_same` |
| `var_equals(name="same", value=false)` | rich | `bonus_same` |

Bonus solution:

```python
money = next_customer()
bill = 7.50
enough = money >= bill
same = money == bill
print(enough, same)
```

**Hints**

1. A comparison gives `True` or `False`. `>=` means "more than or equal to".
   *BM:* Perbandingan beri `True` atau `False`. `>=` bermaksud "lebih atau sama dengan".
2. A customer with exactly RM7.50 has enough too.
   *BM:* Pelanggan dengan tepat RM7.50 pun cukup.
3. Change the line `enough = False` to `enough = money >= bill`. Keep the other lines.
   *BM:* Tukar baris `enough = False` kepada `enough = money >= bill`. Biarkan baris lain.

**Wrong samples** (must fail as shown)

- Expect **exact_false**:

  ```python
  money = next_customer()
  bill = 7.50
  enough = money > bill
  ```

- Expect **SyntaxError**:

  ```python
  money = next_customer()
  bill = 7.50
  enough = money => bill
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `rich_false` | A customer with RM10 can pay. `enough` should be True. | Pelanggan ada RM10 boleh bayar. `enough` sepatutnya True. |
| `short_true` | A customer with RM5 can't pay RM7.50. `enough` should be False. | Pelanggan ada RM5 tak cukup untuk RM7.50. `enough` sepatutnya False. |
| `exact_false` | Exactly RM7.50 is enough. Try `>=` instead of `>`. | Tepat RM7.50 pun cukup. Cuba `>=` dan bukan `>`. |
| `use_compare` | Use a comparison such as `>=` to work out `enough`. | Guna perbandingan seperti `>=` untuk kira `enough`. |
| `bonus_same` | `same = money == bill` (two equals signs to compare). | `same = money == bill` (dua sama dengan untuk banding). |

### Level 7 · Lunch rush / Waktu puncak

World **gerai** · concept **checkpoint** · 9 min · line target 10 · **checkpoint** (prompt backup save) · API: `print()`, `next_customer()`, `give_change()`

**Story.** It's lunchtime! Three customers each buy Set A for RM7.50. Robo must give each one the right change.  
*BM:* Waktu makan tengah hari! Tiga pelanggan beli Set A RM7.50 seorang. Robo kena beri baki yang betul.

**Task.** For each customer: get their money with `next_customer()`, work out `change`, then call `give_change(change)`.  
*BM:* Untuk setiap pelanggan: dapatkan duit dengan `next_customer()`, kira `change`, kemudian panggil `give_change(change)`.

> Note for facilitators: Writing the same 3 lines three times is deliberate: it sets up the 'why loops?' moment in Session 2.

**Starter code**

```python
bill = 7.50

# Customer 1
money = next_customer()
change = money - bill
give_change(change)

# Customer 2

# Customer 3
```

**Solution**

```python
bill = 7.50

# Customer 1
money = next_customer()
change = money - bill
give_change(change)

# Customer 2
money = next_customer()
change = money - bill
give_change(change)

# Customer 3
money = next_customer()
change = money - bill
give_change(change)
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `rush` | Lunch queue / Barisan makan tengah hari | `{"customers": [10, 20, 7.5]}` |
| `rush2` | Second queue / Barisan kedua | `{"customers": [50, 8, 10]}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `action_count(action="customer", equals=3)` | all | `serve_all` |
| `action_count(action="change", equals=3)` | all | `change_missing` |
| `changes_equal(values=[2.5, 12.5, 0])` | rush | `change_wrong` |
| `changes_equal(values=[42.5, 0.5, 2.5])` | rush2 | `change_wrong` |

**Bonus.** Keep a running total of the money taken in `takings` (it should be 3 × RM7.50).  
*BM:* Kira jumlah duit diterima dalam `takings` (sepatutnya 3 × RM7.50).

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="takings", value=22.5)` | all | `bonus_takings` |

Bonus solution:

```python
bill = 7.50
takings = 0

money = next_customer()
give_change(money - bill)
takings = takings + bill

money = next_customer()
give_change(money - bill)
takings = takings + bill

money = next_customer()
give_change(money - bill)
takings = takings + bill
```

**Hints**

1. Customers 2 and 3 need the same 3 lines as customer 1.
   *BM:* Pelanggan 2 dan 3 perlukan 3 baris yang sama seperti pelanggan 1.
2. Copy the three lines under `# Customer 1` and paste them under each comment.
   *BM:* Salin tiga baris di bawah `# Customer 1` dan tampal di bawah setiap komen.
3. Each customer:
   ```
   money = next_customer()
   change = money - bill
   give_change(change)
   ```
   *BM:* Setiap pelanggan:
   ```
   money = next_customer()
   change = money - bill
   give_change(change)
   ```

**Wrong samples** (must fail as shown)

- Expect **serve_all**:

  ```python
  bill = 7.50
  money = next_customer()
  change = money - bill
  give_change(change)
  ```

- Expect **change_missing**: the formula is right, but the last customer gets no `give_change(...)` line.

- Expect **change_wrong**:

  ```python
  bill = 7.50
  money = next_customer()
  give_change(bill - money)
  money = next_customer()
  give_change(bill - money)
  money = next_customer()
  give_change(bill - money)
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `serve_all` | All 3 customers need to be served. Call `next_customer()` three times. | Ketiga-tiga pelanggan perlu dilayan. Panggil `next_customer()` tiga kali. |
| `change_missing` | Robo must give change to every customer: one `give_change(...)` for each. | Robo mesti beri baki kepada setiap pelanggan: satu `give_change(...)` untuk setiap seorang. |
| `change_wrong` | Some change is wrong. Change is money minus bill: `money - bill`. | Ada baki yang salah. Baki ialah duit tolak bil: `money - bill`. |
| `bonus_takings` | Start with `takings = 0` and add `bill` after each customer. | Mula dengan `takings = 0` dan tambah `bill` selepas setiap pelanggan. |

---

## Session 2 · Dusun (levels 8–13)

### Level 8 · Only the ripe one / Yang masak sahaja

World **dusun** · concept **if** · 6 min · line target 2 · API: `print()`, `is_ripe()`, `pick()`

**Story.** Pak Abu says: "Only pick a durian when it is ripe. Unripe durian is no good!"  
*BM:* Pak Abu berkata: "Petik durian bila dah masak sahaja. Durian mentah tak sedap!"

**Task.** Use `if is_ripe():` so Robo only calls `pick()` when the fruit is ripe. An `if` asks a yes/no question. The indented line under it runs only when the answer is yes.  
*BM:* Guna `if is_ripe():` supaya Robo hanya panggil `pick()` bila buah masak. `if` tanya soalan ya/tidak. Baris di bawahnya yang ada 4 ruang kosong di depan hanya jalan bila jawapannya ya.

**Starter code**

```python
# Pick the durian only if it is ripe.
# An if line ends with a colon :
# The line under it starts with 4 spaces:
#
# if something():
#     do_this()
#
# Now write your own if below:
```

**Solution**

```python
if is_ripe():
    pick()
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `ripe` | Ripe tree / Pokok masak | `{"trees": ["ripe"], "start": 0}` |
| `unripe` | Unripe tree / Pokok mentah | `{"trees": ["raw"], "start": 0}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `picked_count(equals=1)` | ripe | `ripe_not_picked` |
| `picked_count(equals=0)` | unripe | `unripe_picked` |
| `no_bad_picks()` | all | `unripe_picked` |
| `code_contains(pattern="\\bif\\b")` | all | `use_if` |

**Bonus.** Also print "Not yet!" when it isn't ripe.  
*BM:* Cetak juga "Not yet!" bila belum masak.

| Check | Scenario | Reason key |
|---|---|---|
| `stdout_contains(text="Not yet", ignoreCase=true)` | unripe | `bonus_print` |

Bonus solution:

```python
if is_ripe():
    pick()
if not is_ripe():
    print("Not yet!")
```

**Hints**

1. Start with `if is_ripe():`. It asks: is this durian ripe? End the line with a colon `:`.
   *BM:* Mula dengan `if is_ripe():`. Ia tanya: durian ini masak? Hujung baris letak titik bertindih `:`.
2. The line under the `if` must start with 4 spaces (press Tab). Put `pick()` there.
   *BM:* Baris di bawah `if` mesti mula dengan 4 ruang (tekan Tab). Letak `pick()` di situ.
3. Try:
   ```
   if is_ripe():
       pick()
   ```
   *BM:* Cuba:
   ```
   if is_ripe():
       pick()
   ```

**Wrong samples** (must fail as shown)

- Expect **unripe_picked**:

  ```python
  pick()
  ```

- Expect **SyntaxError**:

  ```python
  if is_ripe()
      pick()
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `ripe_not_picked` | This durian is ripe, but Robo didn't pick it. | Durian ini masak, tapi Robo tak petik. |
| `unripe_picked` | Robo picked an unripe durian! Only `pick()` inside the `if`. | Robo petik durian mentah! Letak `pick()` dalam `if` sahaja. |
| `use_if` | Use an `if` so Robo decides for itself. | Guna `if` supaya Robo buat keputusan sendiri. |
| `bonus_print` | Print "Not yet!" when the fruit isn't ripe. | Print "Not yet!" bila buah belum masak. |

### Level 9 · Pick or wait / Petik atau tunggu

World **dusun** · concept **if** · 6 min · line target 4 · API: `print()`, `is_ripe()`, `pick()`, `wait()`

**Story.** Now Pak Abu wants Robo to wait politely when a durian isn't ready, instead of doing nothing.  
*BM:* Sekarang Pak Abu nak Robo tunggu dengan sopan bila durian belum sedia, bukan diam sahaja.

**Task.** Add `else:` so Robo calls `wait()` when the fruit isn't ripe.  
*BM:* Tambah `else:` supaya Robo panggil `wait()` bila buah belum masak.

**Starter code**

```python
if is_ripe():
    pick()
```

**Solution**

```python
if is_ripe():
    pick()
else:
    wait()
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `ripe` | Ripe tree / Pokok masak | `{"trees": ["ripe"], "start": 0}` |
| `unripe` | Unripe tree / Pokok mentah | `{"trees": ["raw"], "start": 0}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `picked_count(equals=1)` | ripe | `ripe_not_picked` |
| `no_bad_picks()` | all | `unripe_picked` |
| `action_count(action="wait", equals=1)` | unripe | `wait_missing` |
| `action_count(action="wait", equals=0)` | ripe | `wait_when_ripe` |
| `code_contains(pattern="\\belse\\b")` | all | `use_else` |

**Bonus.** Also print "Wait for it!" when Robo waits.  
*BM:* Print juga "Wait for it!" bila Robo tunggu.

| Check | Scenario | Reason key |
|---|---|---|
| `stdout_contains(text="Wait for it", ignoreCase=true)` | unripe | `bonus_print` |

Bonus solution:

```python
if is_ripe():
    pick()
else:
    wait()
    print("Wait for it!")
```

**Hints**

1. `else:` runs when the `if` is not True.
   *BM:* `else:` berjalan bila `if` tidak True.
2. `else:` lines up with `if` (no spaces before it) and ends with a colon.
   *BM:* `else:` sebaris dengan `if` (tiada ruang di depan) dan berakhir dengan titik bertindih.
3. Try:
   ```
   if is_ripe():
       pick()
   else:
       wait()
   ```
   *BM:* Cuba:
   ```
   if is_ripe():
       pick()
   else:
       wait()
   ```

**Wrong samples** (must fail as shown)

- Expect **wait_missing**:

  ```python
  if is_ripe():
      pick()
  ```

- Expect **SyntaxError**:

  ```python
  if is_ripe():
      pick()
      else:
      wait()
  ```

- Expect **wait_when_ripe**:

  ```python
  if is_ripe():
      pick()
  wait()
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `ripe_not_picked` | This durian is ripe, but Robo didn't pick it. | Durian ini masak, tapi Robo tak petik. |
| `unripe_picked` | Robo picked an unripe durian! | Robo petik durian mentah! |
| `wait_missing` | When the durian isn't ripe, Robo should call `wait()`. | Bila durian belum masak, Robo patut panggil `wait()`. |
| `wait_when_ripe` | Robo waited at a ripe tree. Put `wait()` under `else:` with 4 spaces. | Robo tunggu di pokok yang masak. Letak `wait()` di bawah `else:` dengan 4 ruang. |
| `use_else` | Use `else:` for the "not ripe" case. | Guna `else:` untuk kes "belum masak". |
| `bonus_print` | Print "Wait for it!" inside the `else`. | Print "Wait for it!" dalam `else`. |

### Level 10 · Ripe, raw or rotten / Masak, mentah atau busuk

World **dusun** · concept **if** · 8 min · line target 7 · API: `print()`, `check()`, `pick()`, `wait()`, `throw()`

**Story.** Some durian have gone rotten. Pak Abu wants those thrown into the compost, not left on the tree.  
*BM:* Ada durian yang dah busuk. Pak Abu nak yang busuk dibuang ke kompos, bukan dibiar di pokok.

**Task.** Use `check()`. Ripe: `pick()`. Raw: `wait()`. Rotten: `throw()`. You'll need `elif`.  
*BM:* Guna `check()`. Masak: `pick()`. Mentah: `wait()`. Busuk: `throw()`. Anda perlukan `elif`.

**Starter code**

```python
state = check()
if state == "ripe":
    pick()
```

**Solution**

```python
state = check()
if state == "ripe":
    pick()
elif state == "raw":
    wait()
else:
    throw()
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `ripe` | Ripe tree / Pokok masak | `{"trees": ["ripe"], "start": 0}` |
| `raw` | Raw tree / Pokok mentah | `{"trees": ["raw"], "start": 0}` |
| `rotten` | Rotten tree / Pokok busuk | `{"trees": ["rotten"], "start": 0}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `picked_count(equals=1)` | ripe | `ripe_not_picked` |
| `no_bad_picks()` | all | `bad_pick` |
| `action_count(action="wait", equals=1)` | raw | `raw_not_waited` |
| `action_count(action="throw", equals=1)` | rotten | `rotten_not_thrown` |
| `action_count(action="throw", equals=0)` | raw | `bad_throw` |
| `code_contains(pattern="\\belif\\b")` | all | `use_elif` |

**Bonus.** Print the state of the fruit before deciding.  
*BM:* Print keadaan buah sebelum buat keputusan.

| Check | Scenario | Reason key |
|---|---|---|
| `stdout_contains(text="rotten")` | rotten | `bonus_print` |

Bonus solution:

```python
state = check()
print(state)
if state == "ripe":
    pick()
elif state == "raw":
    wait()
else:
    throw()
```

**Hints**

1. `elif` means "else, if": it checks a second condition.
   *BM:* `elif` bermaksud "jika tidak, jika": ia semak syarat kedua.
2. Compare with two equals signs and quotes: `state == "raw"`.
   *BM:* Banding dengan dua sama dengan dan tanda petik: `state == "raw"`.
3. Try:
   ```
   state = check()
   if state == "ripe":
       pick()
   elif state == "raw":
       wait()
   else:
       throw()
   ```
   *BM:* Cuba:
   ```
   state = check()
   if state == "ripe":
       pick()
   elif state == "raw":
       wait()
   else:
       throw()
   ```

**Wrong samples** (must fail as shown)

- Expect **SyntaxError**:

  ```python
  state = check()
  if state = "ripe":
      pick()
  ```

- Expect **rotten_not_thrown**:

  ```python
  state = check()
  if state == "ripe":
      pick()
  elif state == "raw":
      wait()
  ```

- Expect **raw_not_waited**:

  ```python
  state = check()
  if state == "ripe":
      pick()
  else:
      throw()
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `ripe_not_picked` | This durian is ripe, but Robo didn't pick it. | Durian ini masak, tapi Robo tak petik. |
| `bad_pick` | Robo tried to pick a durian that isn't ripe. | Robo cuba petik durian yang belum masak. |
| `raw_not_waited` | For a raw durian, Robo should `wait()`. | Untuk durian mentah, Robo patut `wait()`. |
| `rotten_not_thrown` | A rotten durian is still on the tree. Robo should `throw()` it. | Durian busuk masih di pokok. Robo patut `throw()`. |
| `bad_throw` | Robo threw away a raw durian! Only throw rotten ones. | Robo buang durian mentah! Buang yang busuk sahaja. |
| `use_elif` | Use `elif` to check the second state. | Guna `elif` untuk semak keadaan kedua. |
| `bonus_print` | Add `print(state)` after `check()`. | Tambah `print(state)` selepas `check()`. |

### Level 11 · Water the row / Siram sebaris

World **dusun** · concept **for** · 7 min · line target 3 · API: `print()`, `move()`, `water()`

**Story.** There are 5 trees in a row and they are thirsty. Writing `move()` and `water()` 5 times is boring. Let a loop do it!  
*BM:* Ada 5 pokok sebaris dan semuanya dahaga. Tulis `move()` dan `water()` 5 kali memang bosan. Biar gelung buat!

**Task.** Use `for i in range(5):` so Robo moves to each tree and waters it.  
*BM:* Guna `for i in range(5):` supaya Robo bergerak ke setiap pokok dan siram.

**Starter code**

```python
# Robo starts at the gate, before tree 1
move()
water()
```

**Solution**

```python
for i in range(5):
    move()
    water()
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `row5` | Row of 5 trees / Sebaris 5 pokok | `{"trees": ["raw", "raw", "raw", "raw", "raw"], "start": -1}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `code_contains(pattern="\\bfor\\b")` | all | `use_for` |
| `range_iterations(action="water", equals=5)` | all | `range_count` |
| `action_count(action="water", equals=5)` | all | `water_all` |
| `robot_at(x=4)` | all | `not_at_end` |

**Bonus.** Print the tree number (1 to 5) each time Robo waters.  
*BM:* Print nombor pokok (1 hingga 5) setiap kali Robo siram.

| Check | Scenario | Reason key |
|---|---|---|
| `stdout_contains(text="5")` | all | `bonus_print` |

Bonus solution:

```python
for i in range(5):
    move()
    water()
    print(i + 1)
```

**Hints**

1. `for i in range(5):` repeats the indented lines 5 times.
   *BM:* `for i in range(5):` ulang baris di bawahnya (yang ada 4 ruang kosong di depan) sebanyak 5 kali.
2. Put `move()` and `water()` under the `for` line, each with 4 spaces.
   *BM:* Letak `move()` dan `water()` di bawah baris `for`, setiap satu dengan 4 ruang.
3. Try:
   ```
   for i in range(5):
       move()
       water()
   ```
   *BM:* Cuba:
   ```
   for i in range(5):
       move()
       water()
   ```

**Wrong samples** (must fail as shown)

- Expect **range_count**:

  ```python
  for i in range(4):
      move()
      water()
  ```

- Expect **water_all** (`water()` outside the loop):

  ```python
  for i in range(5):
      move()
  water()
  ```

- Expect **water_all** (`water()` twice):

  ```python
  for i in range(5):
      move()
      water()
      water()
  ```

- Expect **IndentationError**:

  ```python
  for i in range(5):
  move()
  water()
  ```

- Expect **RowEnd**:

  ```python
  for i in range(6):
      move()
      water()
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `range_count` | There are 5 trees, so the loop should run 5 times: use `range(5)`. | Ada 5 pokok, jadi gelung patut jalan 5 kali: guna `range(5)`. |
| `water_all` | Robo should water each tree once. Write `water()` once, indented (4 spaces) inside the loop. | Robo patut siram setiap pokok sekali. Tulis `water()` sekali sahaja, dengan 4 ruang kosong di depan (tekan Tab), di dalam gelung. |
| `not_at_end` | Robo should finish at the last tree. | Robo patut berhenti di pokok terakhir. |
| `use_for` | Use a `for` loop instead of writing the lines 5 times. | Guna gelung `for` dan bukan tulis baris 5 kali. |
| `bonus_print` | Inside the loop, `print(i + 1)` shows 1 to 5. | Dalam gelung, `print(i + 1)` papar 1 hingga 5. |

### Level 12 · Only the ripe ones / Yang masak sahaja (sebaris)

World **dusun** · concept **for** · 9 min · line target 4 · API: `print()`, `move()`, `is_ripe()`, `check()`, `pick()`, `throw()`

**Story.** Pak Abu: "Walk along the whole row and pick only the ripe durian. Leave the others on the tree!"  
*BM:* Pak Abu: "Jalan sepanjang barisan dan petik durian yang masak sahaja. Biar yang lain di pokok!"

**Task.** Use a `for` loop with an `if` inside it. There are 6 trees.  
*BM:* Guna gelung `for` dengan `if` di dalamnya. Ada 6 pokok.

**Starter code**

```python
for i in range(6):
    move()
    # Add an if inside the loop, like this:
    # if is_ripe():
    #     pick()
    # The line under the if has 8 spaces.
```

**Solution**

```python
for i in range(6):
    move()
    if is_ripe():
        pick()
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `mixed` | Mixed row / Barisan bercampur | `{"trees": ["ripe", "raw", "ripe", "rotten", "raw", "ripe"], "start": -1}` |
| `allripe` | All ripe / Semua masak | `{"trees": ["ripe", "ripe", "ripe", "ripe", "ripe", "ripe"], "start": -1}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `all_ripe_picked()` | all | `missed_ripe` |
| `no_bad_picks()` | all | `bad_pick` |
| `robot_at(x=5)` | all | `not_at_end` |
| `code_contains(pattern="\\bfor\\b")` | all | `use_for` |
| `code_contains(pattern="\\bif\\b")` | all | `use_if` |

**Bonus.** Also throw away the rotten durian. Use `check()` and `elif`.  
*BM:* Buang juga durian busuk. Guna `check()` dan `elif`.

| Check | Scenario | Reason key |
|---|---|---|
| `action_count(action="throw", equals=1)` | mixed | `bonus_throw` |

Bonus solution:

```python
for i in range(6):
    move()
    state = check()
    if state == "ripe":
        pick()
    elif state == "rotten":
        throw()
```

**Hints**

1. The `if` goes inside the loop, so it runs at every tree.
   *BM:* `if` diletak dalam gelung, supaya ia berjalan di setiap pokok.
2. `pick()` needs 8 spaces: 4 for the loop and 4 for the `if`.
   *BM:* `pick()` perlukan 8 ruang: 4 untuk gelung dan 4 untuk `if`.
3. Try:
   ```
   for i in range(6):
       move()
       if is_ripe():
           pick()
   ```
   *BM:* Cuba:
   ```
   for i in range(6):
       move()
       if is_ripe():
           pick()
   ```

**Wrong samples** (must fail as shown)

- Expect **missed_ripe**:

  ```python
  for i in range(6):
      move()
  if is_ripe():
      pick()
  ```

- Expect **bad_pick**:

  ```python
  for i in range(6):
      move()
      pick()
  ```

- Expect **missed_sale** (`>` instead of `>=`, so RM15 exactly is sent away):

  ```python
  durian = 0
  for i in range(10):
      move()
      if is_ripe():
          pick()
          durian = durian + 1
  takings = 0
  while durian > 0:
      money = next_customer()
      if money > 15:
          serve("durian", 1)
          durian = durian - 1
          takings = takings + 15
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `missed_ripe` | Some ripe durian are still on the trees. Is your `if` inside the loop? | Masih ada durian masak di pokok. Adakah `if` anda dalam gelung? |
| `bad_pick` | Robo tried to pick a durian that isn't ripe. | Robo cuba petik durian yang belum masak. |
| `not_at_end` | Robo should walk all 6 trees: use `range(6)`. | Robo patut jalan ke semua 6 pokok: guna `range(6)`. |
| `use_for` | Use a `for` loop to walk the row. | Guna gelung `for` untuk jalan sepanjang barisan. |
| `use_if` | Use an `if` to decide at each tree. | Guna `if` untuk buat keputusan di setiap pokok. |
| `bonus_throw` | Use `check()`: if it's "rotten", call `throw()`. | Guna `check()`: kalau "rotten", panggil `throw()`. |

### Level 13 · Count the harvest / Kira hasil tuaian

World **dusun** · concept **checkpoint** · 9 min · line target 8 · **checkpoint** (prompt backup save) · API: `print()`, `move()`, `is_ripe()`, `check()`, `pick()`, `throw()`

**Story.** Pak Abu sells each durian for RM15. He wants to know how many Robo picked and how much they're worth.  
*BM:* Pak Abu jual sebiji durian RM15. Dia nak tahu berapa biji Robo petik dan berapa nilainya.

**Task.** Walk 8 trees and pick the ripe ones. Add 1 to `count` for each one you pick. After the loop, work out `earnings = count * 15`. Then print both.  
*BM:* Jalan 8 pokok dan petik yang masak. Tambah 1 kepada `count` untuk setiap yang dipetik. Selepas gelung, kira `earnings = count * 15`. Kemudian print kedua-duanya.

**Starter code**

```python
count = 0
for i in range(8):
    move()
    # Add an if here, like this:
    # if is_ripe():
    #     (pick it, then count + 1)

print(count)
```

**Solution**

```python
count = 0
for i in range(8):
    move()
    if is_ripe():
        pick()
        count = count + 1
earnings = count * 15
print(count, earnings)
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `rowA` | Row A / Barisan A | `{"trees": ["ripe", "raw", "ripe", "ripe", "rotten", "raw", "ripe", "raw"], "start": -1}` |
| `rowB` | Row B / Barisan B | `{"trees": ["raw", "ripe", "ripe", "ripe", "ripe", "ripe", "rotten", "ripe"], "start": -1}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `all_ripe_picked()` | all | `missed_ripe` |
| `no_bad_picks()` | all | `bad_pick` |
| `code_not_contains(pattern="^\\s*count\\s*[-+]\\s*\\d+\\s*$", flags="m")` | all | `count_not_stored` |
| `var_equals(name="count", value=4)` | rowA | `count_wrong` |
| `var_equals(name="count", value=6)` | rowB | `count_wrong` |
| `var_equals(name="earnings", value=60)` | rowA | `earnings_wrong` |
| `var_equals(name="earnings", value=90)` | rowB | `earnings_wrong` |
| `stdout_contains(text="60")` | rowA | `earnings_not_printed` |
| `stdout_contains(text="90")` | rowB | `earnings_not_printed` |
| `stdout_contains(text="4")` | rowA | `count_not_printed` |
| `stdout_contains(text="6")` | rowB | `count_not_printed` |

**Bonus.** Also count rotten durian in `rotten` (and throw them away).  
*BM:* Kira juga durian busuk dalam `rotten` (dan buang).

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="rotten", value=1)` | all | `bonus_rotten` |

Bonus solution:

```python
count = 0
rotten = 0
for i in range(8):
    move()
    state = check()
    if state == "ripe":
        pick()
        count = count + 1
    elif state == "rotten":
        throw()
        rotten = rotten + 1
earnings = count * 15
print(count, earnings, rotten)
```

**Hints**

1. `count = count + 1` adds one to the count.
   *BM:* `count = count + 1` tambah satu kepada kiraan.
2. Put `count = count + 1` inside the `if`, right under `pick()`. Work out `earnings` after the loop.
   *BM:* Letak `count = count + 1` dalam `if`, betul-betul di bawah `pick()`. Kira `earnings` selepas gelung.
3. Try:
   ```
   count = 0
   for i in range(8):
       move()
       if is_ripe():
           pick()
           count = count + 1
   earnings = count * 15
   print(count, earnings)
   ```
   *BM:* Cuba:
   ```
   count = 0
   for i in range(8):
       move()
       if is_ripe():
           pick()
           count = count + 1
   earnings = count * 15
   print(count, earnings)
   ```

**Wrong samples** (must fail as shown)

- Expect **count_wrong**:

  ```python
  for i in range(8):
      count = 0
      move()
      if is_ripe():
          pick()
          count = count + 1
  earnings = count * 15
  ```

- Expect **earnings_wrong**:

  ```python
  count = 0
  for i in range(8):
      move()
      if is_ripe():
          pick()
          count = count + 1
  earnings = 4 * 15
  ```

- Expect **earnings_not_printed**: the solution, but ending with `print(count)` only.
- Expect **count_not_stored**: `count + 1` on its own line, which works out a number but stores nothing.
- Expect **count_not_printed**: the solution, but ending with `print(earnings)` only.

**Reason messages**

| Key | English | BM |
|---|---|---|
| `missed_ripe` | Some ripe durian are still on the trees. | Masih ada durian masak di pokok. |
| `bad_pick` | Robo tried to pick a durian that isn't ripe. | Robo cuba petik durian yang belum masak. |
| `count_wrong` | `count` doesn't match the durian picked. Start `count = 0` before the loop, and add 1 inside the `if`. | `count` tak sama dengan durian dipetik. Mula `count = 0` sebelum gelung, dan tambah 1 dalam `if`. |
| `count_not_stored` | `count + 1` works out a number but doesn't store it. Write `count = count + 1`. | `count + 1` mengira nombor tetapi tidak menyimpannya. Tulis `count = count + 1`. |
| `count_not_printed` | Print the count too, not only the earnings: `print(count, earnings)`. | Print `count` juga, bukan `earnings` sahaja: `print(count, earnings)`. |
| `earnings_not_printed` | Print `earnings` too: `print(count, earnings)`. | Print `earnings` juga: `print(count, earnings)`. |
| `earnings_wrong` | `earnings` should be `count * 15`, worked out from `count`. | `earnings` sepatutnya `count * 15`, dikira daripada `count`. |
| `bonus_rotten` | Start `rotten = 0`, and add 1 when `check()` says "rotten". | Mula `rotten = 0`, dan tambah 1 bila `check()` kata "rotten". |

---

## Session 3 · while loops and Hari Pasar (levels 14–16)

### Level 14 · Water until empty / Siram sampai habis

World **dusun** · concept **while** · 10 min · line target 6 · API: `print()`, `move()`, `water()`, `tank_level()`

**Story.** Robo's water tank holds a few litres and each tree needs 2 litres. Robo should keep watering until the tank is empty.  
*BM:* Tangki air Robo ada beberapa liter dan setiap pokok perlukan 2 liter. Robo patut terus siram sampai tangki kosong.

**Task.** Use `while tank > 0:`. Each time round: `move()`, `water()`, and take 2 litres away from `tank`.  
*BM:* Guna `while tank > 0:`. Setiap pusingan: `move()`, `water()`, dan tolak 2 liter daripada `tank`.

**Starter code**

```python
tank = tank_level()
while tank > 0:
    move()
    water()
    # use 2 litres here

print("Tank empty!")
```

**Solution**

```python
tank = tank_level()
while tank > 0:
    move()
    water()
    tank = tank - 2
print("Tank empty!")
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `tank10` | Full tank (10 litres) / Tangki penuh (10 liter) | `{"trees": ["raw", "raw", "raw", "raw", "raw", "raw", "raw", "raw", "raw", "raw"], "start": -1, "tank": 10}` |
| `tank6` | Small tank (6 litres) / Tangki kecil (6 liter) | `{"trees": ["raw", "raw", "raw", "raw", "raw", "raw", "raw", "raw", "raw", "raw"], "start": -1, "tank": 6}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `action_count(action="water", equals=5)` | tank10 | `water_count` |
| `action_count(action="water", equals=3)` | tank6 | `water_count` |
| `var_equals(name="tank", value=0)` | all | `tank_not_empty` |
| `code_contains(pattern="\\bwhile\\b")` | all | `use_while` |

**Bonus.** Count the trees watered in `watered`.  
*BM:* Kira pokok yang disiram dalam `watered`.

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="watered", value=5)` | tank10 | `bonus_watered` |
| `var_equals(name="watered", value=3)` | tank6 | `bonus_watered` |

Bonus solution:

```python
tank = tank_level()
watered = 0
while tank > 0:
    move()
    water()
    tank = tank - 2
    watered = watered + 1
print(watered)
```

**Hints**

1. `while` keeps repeating as long as its condition is True.
   *BM:* `while` terus ulang selagi syaratnya True.
2. If `tank` never gets smaller, the loop never stops. Inside the loop: `tank = tank - 2`.
   *BM:* Kalau `tank` tak pernah berkurang, gelung tak akan berhenti. Dalam gelung: `tank = tank - 2`.
3. Try:
   ```
   tank = tank_level()
   while tank > 0:
       move()
       water()
       tank = tank - 2
   print("Tank empty!")
   ```
   *BM:* Cuba:
   ```
   tank = tank_level()
   while tank > 0:
       move()
       water()
       tank = tank - 2
   print("Tank empty!")
   ```

**Wrong samples** (must fail as shown)

- Expect **RowEnd**:

  ```python
  tank = tank_level()
  while tank > 0:
      move()
      water()
  ```

- Expect **water_count**:

  ```python
  tank = tank_level()
  while tank >= 0:
      move()
      water()
      tank = tank - 2
  ```

- Expect **water_count**:

  ```python
  tank = 10
  for i in range(5):
      move()
      water()
      tank = tank - 2
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `water_count` | Robo watered the wrong number of trees. Each tree uses 2 litres, and Robo stops when the tank is empty. | Robo siram bilangan pokok yang salah. Setiap pokok guna 2 liter, dan Robo berhenti bila tangki kosong. |
| `tank_not_empty` | `tank` should end at 0. Take away 2 each time round: `tank = tank - 2`. | `tank` patut berakhir 0. Tolak 2 setiap pusingan: `tank = tank - 2`. |
| `use_while` | Use a `while` loop, because the number of trees depends on the tank. | Guna gelung `while`, kerana bilangan pokok bergantung pada tangki. |
| `bonus_watered` | Start `watered = 0` and add 1 each time round. | Mula `watered = 0` dan tambah 1 setiap pusingan. |

### Level 15 · Fill the basket / Penuhkan bakul

World **dusun** · concept **while** · 10 min · line target 6 · API: `print()`, `move()`, `is_ripe()`, `check()`, `pick()`

**Story.** Robo's basket holds exactly 8 durian. Pak Abu wants Robo to stop as soon as it is full.  
*BM:* Bakul Robo muat tepat 8 biji durian. Pak Abu nak Robo berhenti sebaik sahaja bakul penuh.

**Task.** Use `while basket < 8:`. Walk, pick ripe durian, and add 1 to `basket` each time you pick.  
*BM:* Guna `while basket < 8:`. Jalan, petik durian masak, dan tambah 1 kepada `basket` setiap kali petik.

**Starter code**

```python
basket = 0
while basket < 8:
    move()
    # pick if ripe and add 1 to basket
```

**Solution**

```python
basket = 0
while basket < 8:
    move()
    if is_ripe():
        pick()
        basket = basket + 1
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `rowA` | Long row with 9 ripe / Barisan panjang, 9 masak | `{"trees": ["ripe", "ripe", "raw", "ripe", "ripe", "rotten", "ripe", "ripe", "raw", "ripe", "ripe", "ripe"], "start": -1}` |
| `rowB` | Row with exactly 8 ripe / Barisan dengan tepat 8 masak | `{"trees": ["raw", "ripe", "ripe", "raw", "ripe", "rotten", "ripe", "raw", "ripe", "ripe", "raw", "raw", "ripe", "rotten", "ripe"], "start": -1}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `picked_count(equals=8)` | all | `basket_count` |
| `no_bad_picks()` | all | `bad_pick` |
| `var_equals(name="basket", value=8)` | all | `basket_var` |
| `robot_at(x=10)` | rowA | `walked_too_far` |
| `code_contains(pattern="\\bwhile\\b")` | all | `use_while` |

**Bonus.** Count how many trees Robo walked past in `steps`.  
*BM:* Kira berapa pokok Robo lalu dalam `steps`.

| Check | Scenario | Reason key |
|---|---|---|
| `var_equals(name="steps", value=11)` | rowA | `bonus_steps` |
| `var_equals(name="steps", value=15)` | rowB | `bonus_steps` |

Bonus solution:

```python
basket = 0
steps = 0
while basket < 8:
    move()
    steps = steps + 1
    if is_ripe():
        pick()
        basket = basket + 1
```

**Hints**

1. The loop stops by itself when `basket < 8` becomes False.
   *BM:* Gelung berhenti sendiri bila `basket < 8` jadi False.
2. Add 1 to `basket` only when Robo picks, so put it inside the `if`.
   *BM:* Tambah 1 kepada `basket` hanya bila Robo petik, jadi letak dalam `if`.
3. Try:
   ```
   basket = 0
   while basket < 8:
       move()
       if is_ripe():
           pick()
           basket = basket + 1
   ```
   *BM:* Cuba:
   ```
   basket = 0
   while basket < 8:
       move()
       if is_ripe():
           pick()
           basket = basket + 1
   ```

**Wrong samples** (must fail as shown)

- Expect **RowEnd**:

  ```python
  basket = 0
  while basket <= 8:
      move()
      if is_ripe():
          pick()
          basket = basket + 1
  ```

- Expect **basket_count**:

  ```python
  basket = 0
  while basket < 8:
      move()
      if is_ripe():
          pick()
      basket = basket + 1
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `basket_count` | The basket should have exactly 8 durian. Add 1 to `basket` only when you pick. | Bakul patut ada tepat 8 biji. Tambah 1 kepada `basket` hanya bila petik. |
| `bad_pick` | Robo tried to pick a durian that isn't ripe. | Robo cuba petik durian yang belum masak. |
| `basket_var` | `basket` should end at 8. | `basket` patut berakhir 8. |
| `walked_too_far` | Robo kept walking after the basket was full. Use `while basket < 8:`. | Robo terus berjalan selepas bakul penuh. Guna `while basket < 8:`. |
| `use_while` | Use a `while` loop, because you don't know how many trees you'll need. | Guna gelung `while`, kerana anda tak tahu berapa pokok diperlukan. |
| `bonus_steps` | Start `steps = 0` and add 1 after every `move()`. | Mula `steps = 0` dan tambah 1 selepas setiap `move()`. |

### Level 16 · Hari Pasar / Hari Pasar

World **pasar** · concept **capstone** · 25 min · line target 14 · **checkpoint** (prompt backup save) · API: `print()`, `move()`, `is_ripe()`, `check()`, `pick()`, `throw()`, `next_customer()`, `serve()`

**Story.** It's market day! First Robo harvests the dusun. Then he sells the durian at the gerai for RM15 each, but only to customers who have enough money.  
*BM:* Hari pasar! Mula-mula Robo tuai hasil dusun. Kemudian dia jual durian di gerai RM15 sebiji, tapi hanya kepada pelanggan yang cukup duit.

**Task.** Part 1: walk 10 trees. Pick the ripe durian and count them in `durian`. Part 2: while you still have durian, call `next_customer()`. Serve each customer who can pay. Add RM15 to `takings` for each sale.  
*BM:* Bahagian 1: jalan 10 pokok. Petik durian masak dan kira dalam `durian`. Bahagian 2: selagi masih ada durian, panggil `next_customer()`. Layan pelanggan yang mampu bayar. Tambah RM15 kepada `takings` bagi setiap jualan.

**Starter code**

```python
# Part 1: harvest the dusun
durian = 0
for i in range(10):
    move()
    # pick ripe durian and count them

# Part 2: sell at the gerai (RM15 each)
takings = 0
while durian > 0:
    money = next_customer()
    # sell 1 only if money is enough

print("Takings: RM", takings)
```

**Solution**

```python
# Part 1: harvest the dusun
durian = 0
for i in range(10):
    move()
    if is_ripe():
        pick()
        durian = durian + 1

# Part 2: sell at the gerai (RM15 each)
takings = 0
while durian > 0:
    money = next_customer()
    if money >= 15:
        serve("durian", 1)
        durian = durian - 1
        takings = takings + 15

print("Takings: RM", takings)
```

**Scenarios**

| id | Label | Setup |
|---|---|---|
| `dayA` | Market day A / Hari pasar A | `{"trees": ["ripe", "raw", "ripe", "ripe", "rotten", "ripe", "raw", "ripe", "ripe", "raw"], "start": -1, "customers": [20, 10, 15, 50, 5, 16, 30, 15, 12, 18, 40, 25]}` |
| `dayB` | Market day B / Hari pasar B | `{"trees": ["raw", "ripe", "rotten", "ripe", "raw", "raw", "ripe", "ripe", "raw", "rotten"], "start": -1, "customers": [8, 15, 40, 14, 25, 30, 9, 20, 15, 60]}` |

**Checks** (in feedback order)

| Check | Scenario | Reason key |
|---|---|---|
| `all_ripe_picked()` | all | `missed_ripe` |
| `no_bad_picks()` | all | `bad_pick` |
| `serve_item(item="durian")` | all | `serve_item` |
| `no_bad_sales()` | all | `bad_sale` |
| `no_missed_sales(price=15)` | all | `missed_sale` |
| `action_count(action="serve", equals=6)` | dayA | `sales_count` |
| `action_count(action="serve", equals=4)` | dayB | `sales_count` |
| `var_equals(name="durian", value=0)` | all | `durian_left` |
| `var_equals(name="takings", value=90)` | dayA | `takings_wrong` |
| `var_equals(name="takings", value=60)` | dayB | `takings_wrong` |

**Bonus.** Print "Sorry, not enough money" to customers who can't pay.  
*BM:* Print "Sorry, not enough money" kepada pelanggan yang tak mampu bayar.

| Check | Scenario | Reason key |
|---|---|---|
| `stdout_contains(text="Sorry", ignoreCase=true)` | dayA | `bonus_sorry` |

Bonus solution:

```python
durian = 0
for i in range(10):
    move()
    if is_ripe():
        pick()
        durian = durian + 1
takings = 0
while durian > 0:
    money = next_customer()
    if money >= 15:
        serve("durian", 1)
        durian = durian - 1
        takings = takings + 15
    else:
        print("Sorry, not enough money")
print("Takings: RM", takings)
```

**Hints**

1. Part 1 is like level 13. Part 2 is like levels 6 and 14 together.
   *BM:* Bahagian 1 macam level 13. Bahagian 2 gabungan level 6 dan 14.
2. In Part 2: `if money >= 15:` then `serve("durian", 1)`, take 1 from `durian`, and add 15 to `takings`.
   *BM:* Dalam Bahagian 2: `if money >= 15:` kemudian `serve("durian", 1)`, tolak 1 daripada `durian`, dan tambah 15 kepada `takings`.
3. Part 2 only. Keep Part 1, `takings = 0` and the last `print`. Replace the old `while` block with:
   ```
   while durian > 0:
       money = next_customer()
       if money >= 15:
           serve("durian", 1)
           durian = durian - 1
           takings = takings + 15
   ```
   *BM:* Bahagian 2 sahaja. Biarkan Bahagian 1, `takings = 0` dan `print` terakhir. Ganti blok `while` lama dengan:
   ```
   while durian > 0:
       money = next_customer()
       if money >= 15:
           serve("durian", 1)
           durian = durian - 1
           takings = takings + 15
   ```

**Wrong samples** (must fail as shown)

- Expect **bad_sale**:

  ```python
  durian = 0
  for i in range(10):
      move()
      if is_ripe():
          pick()
          durian = durian + 1
  takings = 0
  while durian > 0:
      money = next_customer()
      serve("durian", 1)
      durian = durian - 1
      takings = takings + 15
  ```

- Expect **ActionLimit**:

  ```python
  durian = 0
  for i in range(10):
      move()
      if is_ripe():
          pick()
          durian = durian + 1
  takings = 0
  while durian > 0:
      money = next_customer()
      if money >= 15:
          serve("durian", 1)
          takings = takings + 15
  ```

**Reason messages**

| Key | English | BM |
|---|---|---|
| `missed_ripe` | Some ripe durian are still on the trees. | Masih ada durian masak di pokok. |
| `bad_pick` | Robo tried to pick a durian that isn't ripe. | Robo cuba petik durian yang belum masak. |
| `serve_item` | Serve the word "durian" in quotes: `serve("durian", 1)`. | Layan perkataan "durian" dalam tanda petik: `serve("durian", 1)`. |
| `bad_sale` | Robo sold a durian to someone who didn't have RM15. Check `money >= 15` first. | Robo jual durian kepada orang yang tiada RM15. Semak `money >= 15` dulu. |
| `missed_sale` | A customer with exactly RM15 can pay, but Robo sent them away. Check your comparison: RM15 is enough, so use `money >= 15`. | Pelanggan yang ada tepat RM15 mampu bayar, tetapi Robo menolaknya. Semak perbandingan anda: RM15 sudah cukup, jadi guna `money >= 15`. |
| `sales_count` | Robo should sell every durian he picked: one per paying customer. | Robo patut jual semua durian yang dipetik: satu untuk setiap pelanggan yang bayar. |
| `durian_left` | There is durian left over. Take 1 away from `durian` after each sale. | Masih ada durian berbaki. Tolak 1 daripada `durian` selepas setiap jualan. |
| `takings_wrong` | `takings` should go up by 15 for each durian sold. | `takings` patut naik 15 untuk setiap durian dijual. |
| `bonus_sorry` | Add an `else:` that prints "Sorry, not enough money". | Tambah `else:` yang print "Sorry, not enough money". |
