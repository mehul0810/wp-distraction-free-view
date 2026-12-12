const { expect, test } = require( '@playwright/test' );

test( 'signed-out readers can open the upgraded package and keep their theme', async ( { page } ) => {
	test.skip( ! process.env.WPDFV_PACKAGE_POST_URL, 'Requires the disposable installed-ZIP fixture.' );

	await page.goto( process.env.WPDFV_PACKAGE_POST_URL );
	const toggle = page.getByRole( 'button', { name: 'Read the package fixture' } );
	const dialog = page.getByRole( 'dialog' );
	await toggle.focus();
	await page.keyboard.press( 'Enter' );
	await expect( dialog.getByText( 'This article came from the installed ZIP fixture.' ) ).toBeVisible();
	await dialog.getByRole( 'button', { name: 'Reader settings' } ).click();
	await dialog.getByRole( 'button', { name: 'Sepia' } ).click();
	await page.keyboard.press( 'Escape' );
	await expect( dialog ).toBeHidden();
	await expect( toggle ).toBeFocused();

	await page.reload();
	await toggle.click();
	await expect( dialog ).toHaveClass( /wpdfv-reader-modal--theme-sepia/ );
} );
