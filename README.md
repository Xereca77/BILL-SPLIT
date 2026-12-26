# Bill Split

Room bill tracker for friends who take turns paying for snacks and dinner.

## Features

- Add friends yourself
- Record a bill with a food name, date, and who paid
- After entering the amount, split equally or type each person's share by hand
- Include every friend at once, or choose friends yourself
- Mark who has paid their share and who still remains
- Dashboard showing who has to give money to which friend, after canceling debts between two people
- Personal dashboard for every friend: their debt, and how much money has to be paid to them

## Run locally

```bash
python -m http.server 8766
```

Then open http://localhost:8766

## Tests

```bash
node --test
```

Records stay in the browser under `billSplitState`. There is no backend.
