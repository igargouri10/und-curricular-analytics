# Program Data Schema

The app reads one JSON file per degree program.

The program picker is powered by `data/programs.json`, which groups programs by college, department, and degree level:

```json
{
  "id": "mechanical-engineering-bs-mechanical-design-stem",
  "name": "Mechanical Engineering BS - Mechanical Design Stem",
  "college": "College of Engineering and Mines",
  "department": "Mechanical Engineering",
  "degreeLevel": "Bachelor of Science",
  "degreeType": "BS",
  "path": "data/mechanical-engineering-bs-mechanical-design-stem.json"
}
```

## Program Fields

```json
{
  "id": "geology-bs",
  "institution": "University of North Dakota",
  "curriculum": "Geology",
  "degreePlan": "Geology",
  "degreeType": "BS",
  "systemType": "semester",
  "cip": "12.3456",
  "metrics": {},
  "longestPath": ["1", "9", "17"],
  "courses": []
}
```

## Course Fields

Required:

```json
{
  "id": "1",
  "name": "Introduction to Geology",
  "prefix": "GEOL",
  "number": "101",
  "credits": 3,
  "term": 1,
  "prerequisites": [],
  "corequisites": [],
  "strictCorequisites": []
}
```

Optional visualization fields:

```json
{
  "dfwRate": 0.12,
  "waitlistLength": 18,
  "termsOfferedPerYear": 2,
  "offeredTerms": [2, 6],
  "equityGaps": {
    "firstGen": true,
    "gender": false,
    "major": false,
    "urm": true,
    "transfer": false
  },
  "complexity": 17,
  "blocking": 11,
  "delay": 6
}
```

Notes:

- `dfwRate` can be written as `0.12` or `12` in the details CSV; the converter normalizes percentages over `1` into decimal rates.
- `offeredTerms` uses degree-plan term numbers. For an 8-semester plan, use values like `1;3;5;7`.
- If visualization fields are missing, the app still renders the curriculum graph and hides those overlays.
