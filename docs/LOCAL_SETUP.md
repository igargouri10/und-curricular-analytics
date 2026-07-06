# Local Setup

This prototype is intentionally dependency-free. It only needs a local Node runtime to serve the files because the browser blocks `fetch()` from reading JSON when `index.html` is opened directly.

## Start the Site

From the project folder:

```powershell
cd C:\Users\your.user.name\Desktop\curricular-analytics-project
& 'C:\Users\your.user.name\.cache\dependencies\node\bin\node.exe' scripts\serve.mjs
```

Then open:

```text
http://127.0.0.1:4173
```

If you install Node locally later, the command can be shorter:

```powershell
node scripts\serve.mjs
```

## Change The Port

```powershell
$env:PORT=5000
node scripts\serve.mjs
```

Then open:

```text
http://127.0.0.1:5000
```
