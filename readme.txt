=== WP Distraction Free View ===
Contributors: mehul0810
Tags: reader mode, reading mode, distraction free, focused reading, accessibility
Donate link: https://buymeacoffee.com/mehulgohil
Requires at least: 6.0
Tested up to: 7.2
Requires PHP: 8.2
Stable tag: 1.9.1
License: GPL-2.0-or-later
License URI: https://www.gnu.org/licenses/gpl-2.0.html

Add a Reader Mode button to WordPress posts and pages so visitors can read without sidebars or menus and choose their own text size and theme.

== Description ==

Give visitors a quieter way to read your articles and guides. A **Read in Reader Mode** button opens the article over the current page, away from menus and sidebars. Readers can enlarge the text, choose a light, dark, or sepia theme, and close the reader to return to the page.

**Try it on one post.** After activation, edit a post and add the **Reader Mode Toggle** block where you want the button. Update the post and open it on your site to try the reader. If you use the classic editor, put `[wpdfv]` on its own line.

**Show the button across your site.** New installations use manual placement for posts and pages. To add the button automatically, open **Settings > Reader Mode > Configure > General**, choose the content types and button position, and save. You can override availability or choose a reader template for an individual post or page in the editor.

**For longer reads**, you can offer a table of contents for articles with two or more headings, reading progress, estimated reading time, or the option to resume an unfinished article. Find these under **Configure > Reading tools**, along with read-aloud for browsers that have a local voice matching the article’s language.

Visitors can also adjust the reading width, print an article, read in fullscreen, or hide media, embeds, and comments when you offer those controls.

== Installation ==

1. Install and activate **WP Distraction Free View** from **Plugins > Add Plugin**.
2. Edit a post or page. Add the **Reader Mode Toggle** block or place `[wpdfv]` in a **Shortcode** block. Update or publish the post or page.
3. Open the published page and select **Read in Reader Mode**. Close the reader to return to the page.

Want to preview an article before editing it? Under **Settings > Reader Mode > About**, select **Try it on one post**. Choose an article and select **Open Reader Mode**. The preview opens in a new tab.

To add the button automatically, open **Settings > Reader Mode > Configure > General**. Under **Toggle placement**, choose **Before content**, **After content**, or **Floating button**, then select **Save settings**. Visit an individual post of a selected content type to see the button.

== Frequently Asked Questions ==

= Why is the Reader Mode button missing? =

New installations start at **Manual only**. Upgrades keep your saved placement. Check **Settings > Reader Mode > Configure > General** for the selected content types and placement. If placement is **Manual only**, check that the post or its template contains the **Reader Mode Toggle** block or `[wpdfv]`.

If the button is missing on just one post or page, edit it and open **Reader Mode > Availability**. Choose **Use global settings** to follow the site setting or **Enabled for this content** to turn Reader Mode on for that item. Save the post or page.

= Can I open Reader Mode with a link? =

Yes. Open Reader Mode on an enabled post or page and use **Copy Reader Mode link** in the toolbar. On a phone, open **More** to find it. You can also add `?reader-mode=1` to a permalink, or `&reader-mode=1` if the URL already has a query string.

= Where are visitor preferences saved? =

Reader Mode remembers appearance choices, such as theme and text size, in the visitor’s browser when local storage is available. It also remembers which media, embeds, and comments the visitor chose to hide, and applies those choices when the site enables the corresponding controls. If **Resume reading** is enabled, visitors can pick up an unfinished article in the same browser.

= Can I change the Reader Mode design? =

Choose the default theme, text size, and reading width under **Settings > Reader Mode > Configure > Appearance**. Administrators with permission to edit CSS can add styles under **Configure > Advanced > Custom CSS**. Start each selector with `.wpdfv-reader-modal` to limit its effect to the open reader. For custom reader templates in a theme or plugin, see the [developer API guide](https://github.com/mehul0810/wp-distraction-free-view/blob/main/docs/developer-api.md).

= Where can I get help? =

See the [setup and troubleshooting guide](https://github.com/mehul0810/wp-distraction-free-view/blob/main/docs/reader-mode-setup.md) or ask in the [WordPress.org support forum](https://wordpress.org/support/plugin/wp-distraction-free-view/).

== Screenshots ==

1. The same article on the site and in Reader Mode. The reader keeps the text in view and leaves out the site navigation and sidebar.
2. A reader adjusts the appearance of the article on a phone.
3. Choose which content types offer Reader Mode and where the button appears under Configure > General.

== Changelog ==

= 1.9.1 =
- Reader Mode preserves heading attributes that contain angle brackets and keeps the surrounding paragraphs intact. Contents links take you to the correct heading when names repeat.
- If you switch articles while Reader Mode is loading, the last article you opened stays in view. Reader Mode checks the article ID before loading content and leaves scripts inside HTML comments inactive.
- If you edit a setting while a save is in progress, your newer edit stays on screen and is marked as unsaved.
- Reader Mode skips repeated checks when hiding media in large galleries. Automatic buttons appear on individual content pages, and pages with several buttons load custom CSS once.
- Companion plugins run their setup when activated. On multisite, Reader Mode uses the current site’s settings and templates, and network activation applies only to sites in that network.
- The structured content API keeps angle brackets in code examples and separates adjacent paragraphs. Built-in discovery metadata uses the post’s written excerpt for its optional description.
- Tested with WordPress 7.2 RC3 on PHP 8.2 through 8.6.

= 1.9.0 =
- Added: Visitor controls for media, embeds, and comments, optional browser read-aloud, per-content availability and template overrides, structured public content, WordPress Abilities API support, and opt-in discovery metadata.
- Added: PreviewShare to the free companion plugin catalog.
- Improved: Redesigned the About and Configure screens with clearer setup guidance, block and shortcode information, admin notices below the header, and a version badge.
- Improved: More Plugins now uses locally bundled plugin icons and compact, responsive three-column cards on desktop.
- Improved: The selected settings tab and Configure section remain open after a page refresh.
- Improved: Formalized and documented the Reader Mode template registry, and split the settings API, plugin catalog, and plugin actions into focused services.

Earlier versions are listed in the [changelog and upgrade notices through 1.9.0](https://github.com/mehul0810/wp-distraction-free-view/blob/1.9.0/readme.txt#L158).

== Upgrade Notice ==

= 1.9.1 =
This update fixes article formatting and heading links. Edits made while settings are saving stay on screen for your next save. If you use discovery metadata, add an excerpt to posts that need a description.

= 1.9.0 =
Adds the redesigned settings screen, per-content overrides, reader content controls, and integration APIs. Existing settings are preserved. Read-aloud and discovery metadata remain opt-in.
