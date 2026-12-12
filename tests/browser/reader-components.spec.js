const { expect, test } = require( '@playwright/test' );
const path = require( 'node:path' );
const fs = require( 'node:fs' );

const coreScripts = process.env.WPDFV_WP_JS_DIR;

async function openFixture( page, content, options = {} ) {
	await page.route( '**/*', ( route ) =>
		route.request().isNavigationRequest()
			? route.fulfill( {
					contentType: 'text/html',
					body: '<meta name="viewport" content="width=device-width, initial-scale=1"><button class="wpdfv-fullscreen-btn" data-post-id="11">Open</button>',
				} )
			: route.abort()
	);
	await page.goto( `https://fixture.invalid${ options.fixturePath || '/' }` );
	const scripts = [
		'vendor/react',
		'vendor/react-dom',
		'hooks',
		'i18n',
		'escape-html',
		'element',
		'primitives',
	];
	if (
		fs.existsSync(
			path.join( coreScripts, 'vendor/react-jsx-runtime.min.js' )
		)
	) {
		scripts.splice( 2, 0, 'vendor/react-jsx-runtime' );
	}
	for ( const name of scripts ) {
		await page.addScriptTag( {
			path: path.join( coreScripts, `${ name }.min.js` ),
		} );
	}
	await page.evaluate(
		( fixture ) => {
			window.wpdfvReaderMode = fixture.options;
			window.wp.apiFetch = () =>
				Promise.resolve( {
					id: 11,
					title: fixture.options.fixtureTitle || 'Article',
					content: fixture.content,
					permalink: 'https://fixture.invalid/article',
					scripts: [],
					toc: fixture.options.toc || [],
				} );
		},
		{ content, options }
	);
	await page.addStyleTag( {
		path: path.resolve( __dirname, '../../assets/dist/wpdfv.css' ),
	} );
	await page.addScriptTag( {
		path: path.resolve( __dirname, '../../assets/dist/js/wpdfv.js' ),
	} );
	if ( ! options.skipOpening ) {
		await page.getByRole( 'button', { name: 'Open', exact: true } ).click();
		await expect( page.locator( '.wpdfv-reader-loading' ) ).toHaveCount(
			0
		);
	}
}

test.describe( 'Reader behavior with WordPress scripts', () => {
	test.skip(
		! coreScripts,
		'Set WPDFV_WP_JS_DIR to the WordPress wp-includes/js/dist directory.'
	);

	test( 'keeps mobile reader settings and actions accessible at narrow widths', async ( {
		page,
	} ) => {
		await page.setViewportSize( { width: 320, height: 640 } );
		await openFixture( page, '<p>Article</p>', {
			loadStyles: true,
			fixtureTitle: 'A field guide to a very long article title',
		} );
		await page.evaluate( () => {
			Object.defineProperty( navigator, 'clipboard', {
				configurable: true,
				value: {
					writeText: ( value ) => {
						window.copiedLink = value;
						return Promise.resolve();
					},
				},
			} );
		} );
		const reader = page.getByRole( 'dialog' );
		const settings = reader.getByRole( 'button', {
			name: 'Text settings',
		} );
		const close = reader.getByRole( 'button', {
			name: 'Close: Exit Reader Mode',
		} );
		const more = reader.locator( '.wpdfv-reader-mobile-actions summary' );
		await expect( settings ).toBeVisible();
		await expect( settings ).toContainText( 'Text settings' );
		await expect( close ).toContainText( 'Close' );
		for ( const control of [ settings, close ] ) {
			const labelFits = await control
				.locator( '.wpdfv-reader-button__text' )
				.evaluate(
					( element ) => element.scrollWidth <= element.clientWidth
				);
			expect( labelFits ).toBe( true );
		}
		await expect( more ).toBeVisible();
		const header = await reader
			.locator( '.components-modal__header' )
			.boundingBox();
		for ( const control of [ settings, close, more ] ) {
			const box = await control.boundingBox();
			expect( box.x ).toBeGreaterThanOrEqual( header.x );
			expect( box.x + box.width ).toBeLessThanOrEqual(
				header.x + header.width
			);
		}
		await settings.click();
		await reader
			.getByRole( 'button', { name: 'Large', exact: true } )
			.click();
		await expect( reader ).toHaveClass( /wpdfv-reader-modal--font-large/ );
		await reader
			.getByRole( 'button', { name: 'Close reader settings' } )
			.click();
		await more.focus();
		await page.keyboard.press( 'Enter' );
		const copy = reader.getByRole( 'button', {
			name: 'Copy Reader Mode link',
		} );
		await expect( copy ).toBeVisible();
		await page.keyboard.press( 'Tab' );
		await expect( copy ).toBeFocused();
		await page.keyboard.press( 'Escape' );
		await expect( more ).toBeFocused();
		await expect( reader ).toBeVisible();
		await more.click();
		await copy.click();
		await expect(
			reader.getByText( 'Reader Mode link copied.' )
		).toBeVisible();
		expect( await page.evaluate( () => window.copiedLink ) ).toContain(
			'reader-mode=1'
		);
		await expect( more ).toBeFocused();
		await close.click();
		await expect( reader ).toHaveCount( 0 );
		await expect(
			page.getByRole( 'button', { name: 'Open', exact: true } )
		).toBeFocused();
	} );

	test( 'keeps the mobile action menu within the viewport in RTL', async ( {
		page,
	} ) => {
		await page.setViewportSize( { width: 320, height: 640 } );
		await openFixture( page, '<p>Article</p>', { loadStyles: true } );
		await page
			.locator( 'html' )
			.evaluate( ( element ) => element.setAttribute( 'dir', 'rtl' ) );
		const more = page.locator( '.wpdfv-reader-mobile-actions summary' );
		await more.click();
		const panel = page.locator( '.wpdfv-reader-mobile-actions__panel' );
		await expect( panel ).toBeVisible();
		const box = await panel.boundingBox();
		expect( box.x ).toBeGreaterThanOrEqual( 0 );
		expect( box.x + box.width ).toBeLessThanOrEqual( 320 );
	} );

	test.describe( 'touch navigation', () => {
		test.use( {
			hasTouch: true,
			isMobile: true,
			viewport: { width: 320, height: 640 },
		} );

		test( 'opens mobile actions and closes the reader by touch', async ( {
			page,
		}, testInfo ) => {
			await openFixture( page, '<p>Article</p>', {
				exitButtonText: 'Return to article',
			} );
			const reader = page.getByRole( 'dialog' );
			const settings = reader.getByRole( 'button', {
				name: 'Text settings',
			} );
			const close = reader.getByRole( 'button', {
				name: 'Close: Return to article',
			} );
			const more = reader.locator(
				'.wpdfv-reader-mobile-actions summary'
			);
			await expect( settings ).toBeVisible();
			await more.tap();
			await expect(
				reader.getByRole( 'button', { name: 'Copy Reader Mode link' } )
			).toBeVisible();
			await page.screenshot( {
				path: testInfo.outputPath( 'reader-touch.png' ),
			} );
			await settings.tap();
			await expect(
				reader.locator( '.wpdfv-reader-mobile-actions' )
			).not.toHaveAttribute( 'open', '' );
			await expect(
				reader.getByRole( 'complementary', { name: 'Reader settings' } )
			).toBeVisible();
			await reader
				.getByRole( 'button', { name: 'Close reader settings' } )
				.tap();
			await close.tap();
			await expect( reader ).toHaveCount( 0 );
		} );
	} );

	test( 'preserves protected media and avoids quadratic containment checks', async ( {
		page,
	} ) => {
		const content =
			'<div class="media-container"><picture><img alt="nested"></picture></div>' +
			'<div class="media-container"><span class="protected">Protected child</span></div>' +
			'<div class="protected"><img alt="protected ancestor"></div>' +
			Array.from(
				{ length: 1000 },
				( _, index ) => `<img alt="Image ${ index }">`
			).join( '' );
		await openFixture( page, content, {
			contentSelectors: {
				media: [ 'img', 'picture', '.media-container' ],
				protected: [ '.protected' ],
			},
		} );
		await page.getByRole( 'button', { name: 'Reader settings' } ).click();
		await page.evaluate( () => {
			window.wpdfvContainsCalls = 0;
			const contains = Element.prototype.contains;
			Element.prototype.contains = function ( node ) {
				window.wpdfvContainsCalls += 1;
				return contains.call( this, node );
			};
		} );
		await page.getByLabel( 'Show images and media' ).uncheck();
		await expect(
			page.locator( '.wpdfv-reader-hidden-media' )
		).toHaveCount( 1001 );
		await expect( page.getByText( 'Protected child' ) ).toBeVisible();
		await expect(
			page.getByAltText( 'protected ancestor' )
		).not.toHaveClass( /wpdfv-reader-hidden-media/ );
		await expect( page.locator( '.media-container' ).first() ).toHaveClass(
			/wpdfv-reader-hidden-media/
		);
		expect(
			await page.evaluate( () => window.wpdfvContainsCalls )
		).toBeLessThan( 10000 );
	} );

	test( 'focuses the Reader heading when an earlier element has the same id', async ( {
		page,
	} ) => {
		await openFixture(
			page,
			'<p id="introduction">Start</p><h2 id="introduction">Introduction</h2><h2 id="conclusion">Conclusion</h2>',
			{
				readerTocEnabled: true,
				toc: [
					{ id: 'introduction', level: 2, text: 'Introduction' },
					{ id: 'conclusion', level: 2, text: 'Conclusion' },
				],
			}
		);
		await page.getByRole( 'link', { name: 'Introduction' } ).click();
		await expect(
			page.locator( '.wpdfv-reader-content h2#introduction' )
		).toBeFocused();
	} );

	test( 'keeps embedded players in keyboard focus order', async ( {
		page,
	} ) => {
		await openFixture(
			page,
			'<iframe title="Audio player" src="about:blank"></iframe>',
			{
				preferenceControlsEnabled: false,
			}
		);
		await page.getByRole( 'button', { name: 'Exit Reader Mode' } ).focus();
		await page.keyboard.press( 'Tab' );
		await expect(
			page.locator( 'iframe[title="Audio player"]' )
		).toBeFocused();
		await page.keyboard.press( 'Shift+Tab' );
		await expect(
			page.getByRole( 'button', { name: 'Exit Reader Mode' } )
		).toBeFocused();
		await page.keyboard.press( 'Escape' );
		await expect(
			page.getByRole( 'button', { name: 'Open', exact: true } )
		).toBeFocused();
	} );

	test( 'uses changed defaults for a visitor who has not chosen preferences', async ( {
		page,
	} ) => {
		await openFixture( page, '<p>Article</p>', {
			defaultReaderTheme: 'light',
			skipOpening: true,
		} );
		expect(
			await page.evaluate( () =>
				localStorage.getItem( 'wpdfv_reader_preferences' )
			)
		).toBeNull();
		await openFixture( page, '<p>Article</p>', {
			defaultReaderTheme: 'dark',
			preferenceControlsEnabled: false,
		} );
		await expect( page.locator( '.wpdfv-reader-modal' ) ).toHaveClass(
			/wpdfv-reader-modal--theme-dark/
		);
	} );

	test( 'preserves an explicit visitor choice when site defaults change', async ( {
		page,
	} ) => {
		await openFixture( page, '<p>Article</p>', {
			defaultReaderTheme: 'light',
		} );
		await page.getByRole( 'button', { name: 'Reader settings' } ).click();
		await page.getByRole( 'button', { name: 'Sepia' } ).click();
		await openFixture( page, '<p>Article</p>', {
			defaultReaderTheme: 'dark',
		} );
		await expect( page.locator( '.wpdfv-reader-modal' ) ).toHaveClass(
			/wpdfv-reader-modal--theme-sepia/
		);
	} );

	test( 'retains an explicit choice that matched the original site default', async ( {
		page,
	} ) => {
		await openFixture( page, '<p>Article</p>', {
			defaultReaderTheme: 'light',
		} );
		await page.getByRole( 'button', { name: 'Reader settings' } ).click();
		await page
			.getByRole( 'button', { name: 'Light', exact: true } )
			.click();
		await openFixture( page, '<p>Article</p>', {
			defaultReaderTheme: 'dark',
		} );
		await expect( page.locator( '.wpdfv-reader-modal' ) ).toHaveClass(
			/wpdfv-reader-modal--theme-light/
		);
	} );

	test( 'preserves distinctive legacy selections without freezing old defaults', async ( {
		page,
	} ) => {
		await openFixture( page, '<p>Article</p>', { skipOpening: true } );
		await page.evaluate( () =>
			localStorage.setItem(
				'wpdfv_reader_preferences',
				JSON.stringify( { theme: 'light', width: 'wide' } )
			)
		);
		await openFixture( page, '<p>Article</p>', {
			defaultReaderTheme: 'dark',
			defaultContentWidth: 'narrow',
		} );
		await expect( page.locator( '.wpdfv-reader-modal' ) ).toHaveClass(
			/wpdfv-reader-modal--theme-dark/
		);
		await expect( page.locator( '.wpdfv-reader-modal' ) ).toHaveClass(
			/wpdfv-reader-modal--width-wide/
		);
	} );

	test( 'uses site defaults when stored preference values are invalid', async ( {
		page,
	} ) => {
		await openFixture( page, '<p>Article</p>', { skipOpening: true } );
		await page.evaluate( () =>
			localStorage.setItem(
				'wpdfv_reader_preferences',
				JSON.stringify( { version: 2, theme: 'invalid' } )
			)
		);
		await openFixture( page, '<p>Article</p>', {
			defaultReaderTheme: 'dark',
		} );
		await expect( page.locator( '.wpdfv-reader-modal' ) ).toHaveClass(
			/wpdfv-reader-modal--theme-dark/
		);
	} );

	test( 'does not read another site’s saved position on the same origin', async ( {
		page,
	} ) => {
		await openFixture( page, '<p>Article</p>', {
			fixturePath: '/site-a/',
			readerResumeEnabled: true,
			positionsStorageKey: 'wpdfv_reader_positions_1',
			skipOpening: true,
		} );
		await page.evaluate( () =>
			localStorage.setItem(
				'wpdfv_reader_positions_1',
				JSON.stringify( {
					entries: {
						11: {
							scrollTop: 480,
							progress: 50,
							updatedAt: Date.now(),
						},
					},
				} )
			)
		);
		await openFixture( page, '<p>Article</p>', {
			fixturePath: '/site-b/',
			readerResumeEnabled: true,
			positionsStorageKey: 'wpdfv_reader_positions_2',
		} );
		await expect(
			page.getByRole( 'button', { name: 'Resume reading' } )
		).toHaveCount( 0 );
		await openFixture( page, '<p>Article</p>', {
			fixturePath: '/site-a/',
			readerResumeEnabled: true,
			positionsStorageKey: 'wpdfv_reader_positions_1',
		} );
		await expect(
			page.getByRole( 'button', { name: 'Resume reading' } )
		).toBeVisible();
	} );

	test( 'honors reduced motion for table of contents navigation', async ( {
		page,
	} ) => {
		await page.emulateMedia( { reducedMotion: 'reduce' } );
		await openFixture(
			page,
			'<h2 id="start">Start</h2><h2 id="end">End</h2>',
			{
				readerTocEnabled: true,
				toc: [
					{ id: 'start', level: 2, text: 'Start' },
					{ id: 'end', level: 2, text: 'End' },
				],
			}
		);
		await page.evaluate( () => {
			window.scrollOptions = null;
			Element.prototype.scrollIntoView = function ( options ) {
				window.scrollOptions = options;
			};
		} );
		await page.getByRole( 'link', { name: 'Start' } ).click();
		expect(
			await page.evaluate( () => window.scrollOptions.behavior )
		).toBe( 'instant' );
	} );

	test( 'coalesces scroll writes and flushes the last position on close', async ( {
		page,
	} ) => {
		await openFixture( page, '<p>Article</p>', {
			readerResumeEnabled: true,
		} );
		await page.evaluate( () => {
			const area = document.querySelector(
				'.wpdfv-reader-modal .components-modal__content'
			);
			Object.defineProperties( area, {
				scrollHeight: { configurable: true, value: 2000 },
				clientHeight: { configurable: true, value: 500 },
				scrollTop: { configurable: true, writable: true, value: 0 },
			} );
			window.positionWrites = 0;
			const original = Storage.prototype.setItem;
			Storage.prototype.setItem = function ( key, value ) {
				if ( key === 'wpdfv_reader_positions' ) window.positionWrites++;
				return original.call( this, key, value );
			};
			for ( let top = 200; top <= 500; top += 10 ) {
				area.scrollTop = top;
				area.dispatchEvent( new Event( 'scroll' ) );
			}
		} );
		expect( await page.evaluate( () => window.positionWrites ) ).toBe( 0 );
		await expect
			.poll( () => page.evaluate( () => window.positionWrites ) )
			.toBe( 1 );
		await page.evaluate( () => {
			const area = document.querySelector(
				'.wpdfv-reader-modal .components-modal__content'
			);
			area.scrollTop = 600;
			area.dispatchEvent( new Event( 'scroll' ) );
			window.dispatchEvent( new Event( 'pagehide' ) );
		} );
		expect( await page.evaluate( () => window.positionWrites ) ).toBe( 2 );
		await page.evaluate( () => {
			const area = document.querySelector(
				'.wpdfv-reader-modal .components-modal__content'
			);
			area.scrollTop = 700;
			area.dispatchEvent( new Event( 'scroll' ) );
		} );
		await page.getByRole( 'button', { name: 'Exit Reader Mode' } ).click();
		await expect
			.poll( () => page.evaluate( () => window.positionWrites ) )
			.toBe( 3 );
		const saved = await page.evaluate( () =>
			JSON.parse( localStorage.getItem( 'wpdfv_reader_positions' ) )
		);
		expect( saved.entries[ 11 ].scrollTop ).toBe( 700 );
	} );

	for ( const flush of [ 'timer', 'close' ] ) {
		test( `starting over discards the pending position on ${ flush }`, async ( {
			page,
		} ) => {
			await openFixture( page, '<p>Article</p>', {
				readerResumeEnabled: true,
				skipOpening: true,
			} );
			await page.evaluate( () =>
				localStorage.setItem(
					'wpdfv_reader_positions',
					JSON.stringify( {
						entries: {
							11: {
								scrollTop: 450,
								progress: 30,
								updatedAt: Date.now(),
							},
						},
					} )
				)
			);
			const open = page.getByRole( 'button', {
				name: 'Open',
				exact: true,
			} );
			await open.click();
			const startOver = page.getByRole( 'button', {
				name: 'Start over',
			} );
			await expect( startOver ).toBeVisible();
			await page.clock.install();
			await startOver.evaluate( ( button ) => {
				const area = button.closest( '.components-modal__content' );
				Object.defineProperties( area, {
					scrollTop: { value: 600 },
					clientHeight: { value: 500 },
					scrollHeight: { value: 2000 },
				} );
				area.dispatchEvent( new Event( 'scroll' ) );
				button.click();
			} );
			if ( flush === 'timer' ) await page.clock.fastForward( 1000 );
			await page.keyboard.press( 'Escape' );
			await expect( page.getByRole( 'dialog' ) ).toBeHidden();
			await open.click();
			await expect(
				page
					.getByRole( 'dialog' )
					.getByText( 'Article', { exact: true } )
					.last()
			).toBeVisible();
			expect(
				await page.evaluate(
					() =>
						JSON.parse(
							localStorage.getItem( 'wpdfv_reader_positions' )
						).entries[ '11' ]
				)
			).toBeUndefined();
			await expect( startOver ).toHaveCount( 0 );
		} );
	}

	test( 'honors reduced motion when resuming a saved position', async ( {
		page,
	} ) => {
		await page.emulateMedia( { reducedMotion: 'reduce' } );
		await openFixture( page, '<p>Article</p>', {
			readerResumeEnabled: true,
			skipOpening: true,
		} );
		await page.evaluate( () =>
			localStorage.setItem(
				'wpdfv_reader_positions',
				JSON.stringify( {
					entries: {
						11: {
							scrollTop: 480,
							progress: 50,
							updatedAt: Date.now(),
						},
					},
				} )
			)
		);
		await page.evaluate( () => {
			window.scrollOptions = null;
			Element.prototype.scrollTo = function ( options ) {
				window.scrollOptions = options;
			};
		} );
		await page.getByRole( 'button', { name: 'Open', exact: true } ).click();
		await page.getByRole( 'button', { name: 'Resume reading' } ).click();
		expect( await page.evaluate( () => window.scrollOptions ) ).toEqual( {
			top: 480,
			behavior: 'instant',
		} );
	} );
} );
