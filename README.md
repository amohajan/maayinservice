# Maayin

A website with a private editor at `/admin`. Its main parts are:

- `/` the main page, where visitors choose
- `/home-improvement/`
- `/home-interior/`
- `/home-improvement/work-with-us/`
- `/home-interior/work-with-us/`
- `/baby/` the Maayin Baby shop

Every save in the editor goes to GitHub, and Netlify rebuilds the site by itself, usually within a minute or two.

## Put it online

### 1. GitHub
1. Create a new repository, for example `maayin-website`.
2. Choose **uploading an existing file** and drag in everything inside this folder (the contents, not the folder itself).
3. Commit to the `main` branch.

### 2. Netlify
1. Choose **Add new project**, then **Import an existing project**, then GitHub, and pick the repository.
2. Deploy. The settings are already in `netlify.toml`.

### 3. Turn on the enquiry form
1. In Netlify, open **Forms** and select **Enable form detection**.
2. Open **Deploys** and trigger a new deploy, so Netlify finds the form.
3. Open **Forms > Submission notifications** and add an email notification with the address that should get enquiries.
   - If the address is not a member of your Netlify team, Netlify emails it a confirmation link. Nothing is forwarded until someone selects **Confirm** in that email.
   - Replying to a notification goes straight to the customer.
   - Every enquiry is also kept on the **Forms** page in Netlify.
4. Send yourself a test enquiry from the live site.

### 4. Turn on the editor login
1. In GitHub, open **Settings > Developer settings > OAuth Apps** and register a new application.
   - Homepage URL: your website address
   - Authorization callback URL: `https://api.netlify.com/auth/done`
2. Copy the Client ID and create a Client Secret.
3. In Netlify, open **Project configuration > Security > OAuth**, select **Install provider**, choose GitHub, and paste both in.
4. Go to `your-site-address/admin` and sign in with GitHub.

Each person who edits the site needs a free GitHub account, added to the repository under **Settings > Collaborators**.

## What you can change in /admin

| Screen | What it does |
| --- | --- |
| Services | Add, remove, hide and reorder services, and choose which page each one is on. The forms update by themselves. |
| Photo gallery | Upload, caption and reorder photos, and choose which page they are on. |
| Main page | The name beside the logo, the question, and the text and photo of the two choices. |
| Home improvement page, Home interior page | Reorder, add or hide parts of each page. About, How it works, Reviews and Questions are ready but hidden. |
| Work with us (one for each side) | The application pages. Turn off **Accept applications** to hide a page and its links. |
| Maayin Baby: shop front | The shop's texts, and **Accept orders**. |
| Maayin Baby: products | Categories, products, prices, photos, sizes, colors and stock. |
| Company details and colors | Phone, email, address, hours, Pennsylvania contractor registration number, logo, social links, announcement bar, colors and Google description. |

The online and in-person consultation options, including the prices, are under **Home interior page > Ways to work with us**.

To change the description box or ask customers something else, open a page and then **Enquiry form**.

Each page has its own form. In Netlify they are called `enquiry` (home improvement), `interior-enquiry` (home interior), `improvement-application` and `interior-application` (work with us). An email notification set to **Any form** covers all of them.

The Work with us forms accept a CV and two work samples. Netlify allows one file per box and 8 MB per form, so the site stops at 7 MB. Files are kept with each application on the **Forms** page in Netlify. They contain personal details, so delete applications you no longer need.

## Maayin Baby

The shop starts as a preview with sample products and made-up prices. Before opening it, replace them under **Maayin Baby: products**, then turn on **Accept orders** under **Maayin Baby: shop front**.

Orders arrive as a Netlify form called `baby-order`. No payment is taken on the website: you contact the customer, confirm the total and arrange payment. Stock is not counted automatically, so turn off **In stock** when something sells out.

## Photos

The starter photos are stock photos from Unsplash (https://unsplash.com/license), loaded from Unsplash's servers. Replace them with photos of your own work when you can. Please do not copy photos from Google Images: most belong to someone, and owners do send bills.

## Logo

The logo is `static/uploads/maayin-logo.svg`. To replace it, upload another file under **Company details and colors**.

## For developers

`node build.mjs` turns `content/*.json` and `static/` into `dist/`. It needs Node 18 or newer and has no packages to install. The editor is Sveltia CMS, set up in `static/admin/config.yml`. The fonts, Schibsted Grotesk and Shantell Sans, are free under the SIL Open Font License.
