import subprocess,sys,time
from pathlib import Path
import httpx
from playwright.sync_api import sync_playwright

root=Path(__file__).resolve().parent
port=8878
server=subprocess.Popen([sys.executable,"-m","http.server",str(port),"--bind","127.0.0.1","--directory",str(root/"site")],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    for _ in range(100):
        try:
            if httpx.get(f"http://127.0.0.1:{port}/").status_code==200:break
        except httpx.HTTPError:time.sleep(.1)
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",headless=True)
        page=browser.new_page(viewport={"width":1440,"height":1000})
        errors=[]
        page.on("pageerror",lambda error: errors.append(str(error)))
        page.goto(f"http://127.0.0.1:{port}/")
        page.locator(".metric").first.wait_for()
        assert page.locator(".metric").count()==4
        (root/"docs").mkdir(exist_ok=True)
        page.screenshot(path=str(root/"docs"/"dashboard.png"),full_page=True)
        page.get_by_role("button",name="Switch to personal").click()
        assert page.locator("#workspace-label").inner_text()=="Personal workspace"
        page.get_by_role("button",name="Import statement").click()
        csv=b"Date,Description,Amount\n2026-12-01,Salary,1000\n2026-12-02,Market,-50.25\n2026-12-03,Cafe,-20\n2026-12-04,Invalid,bad"
        page.locator("#csv-file").set_input_files({"name":"statement.csv","mimeType":"text/csv","buffer":csv})
        page.get_by_role("button",name="Import 3 transactions").wait_for()
        assert "Invalid rows" in page.locator(".import-stats").inner_text()
        page.get_by_role("button",name="Import 3 transactions").click()
        assert page.locator("tbody tr").count()==3
        page.get_by_role("button",name="Import statement").click()
        page.locator("#csv-file").set_input_files({"name":"statement.csv","mimeType":"text/csv","buffer":csv})
        page.get_by_text("No new valid transactions to import.").wait_for()
        page.locator('#nav button[data-view="budgets"]').click()
        page.get_by_role("button",name="+ Set budget").click()
        page.locator("#budget-category").select_option("Groceries")
        page.locator("#budget-amount").fill("40")
        page.get_by_role("button",name="Save budget").click()
        assert "Over budget" in page.locator(".budget-card").inner_text()
        page.get_by_role("button",name="Add transaction").click()
        page.locator("#tx-type").select_option("transfer")
        page.locator("#tx-date").fill("2026-12-05")
        page.locator("#tx-description").fill("Savings account")
        page.locator("#tx-amount").fill("100")
        page.get_by_role("button",name="Save transaction").click()
        page.get_by_role("button",name="Overview").click()
        assert "$1,000.00" in page.locator(".metrics").inner_text()
        assert "$70.25" in page.locator(".metrics").inner_text()
        assert "$929.75" in page.locator(".metrics").inner_text()
        page.get_by_role("button",name="Transactions").click()
        page.get_by_label("Search transactions").fill("Market")
        assert page.locator("tbody tr").count()==1
        page.get_by_role("button",name="Edit",exact=True).click()
        page.locator("#tx-amount").fill("60.25")
        page.get_by_role("button",name="Save transaction").click()
        assert "$60.25" in page.locator("tbody").inner_text()
        with page.expect_download() as dl:
            page.get_by_role("button",name="Export CSV").click()
        assert dl.value.suggested_filename=="ledgerx-2026-12.csv"
        page.reload()
        assert page.locator("#workspace-label").inner_text()=="Personal workspace"
        page.get_by_role("button",name="Transactions").click()
        page.locator("#month").fill("2026-12")
        assert page.locator("tbody tr").count()==4
        page.get_by_role("button",name="Settings & backup").click()
        with page.expect_download() as dl:
            page.get_by_role("button",name="Download backup").click()
        assert dl.value.suggested_filename=="ledgerx-personal-backup.json"
        backup=Path(dl.value.path()).read_bytes()
        page.get_by_role("button",name="Transactions").click()
        page.get_by_label("Search transactions").fill("Market")
        page.get_by_role("button",name="Edit",exact=True).click()
        page.once("dialog",lambda dialog:dialog.accept())
        page.get_by_role("button",name="Delete",exact=True).click()
        page.get_by_text("No transactions match the selected filters.").wait_for()
        page.get_by_role("button",name="Settings & backup").click()
        page.once("dialog",lambda dialog:dialog.accept())
        page.locator("#backup-file").set_input_files({"name":"backup.json","mimeType":"application/json","buffer":backup})
        page.get_by_text("Backup restored.").wait_for()
        page.get_by_role("button",name="Transactions").click()
        page.get_by_label("Search transactions").fill("Market")
        assert "$60.25" in page.locator("tbody").inner_text()
        page.set_viewport_size({"width":390,"height":844})
        page.get_by_role("button",name="Overview").click()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        assert not errors, errors
        print("Browser verified sample/personal isolation, real CSV import/deduplication, budget, transfer exclusion, edit, export, persistence and mobile layout.")
        browser.close()
finally:
    server.terminate();server.wait(timeout=10)

