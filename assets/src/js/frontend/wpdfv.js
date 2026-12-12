import '../../css/frontend/wpdfv.scss';

import apiFetch from '@wordpress/api-fetch';
import {
	createElement,
	forwardRef,
	RawHTML,
	render,
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
} from '@wordpress/element';
import { __, sprintf } from '@wordpress/i18n';
import { Path, SVG } from '@wordpress/primitives';

const CONTENT_PATH = '/wp-distraction-free-view/v1/content/';
const READER_CONFIG = window.wpdfvReaderMode || {};
const DEFAULT_STORAGE_KEY = 'wpdfv_reader_preferences';
const DEFAULT_POSITIONS_STORAGE_KEY = 'wpdfv_reader_positions';
const MAX_POSITION_ENTRIES = 50;
const POSITION_MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const MIN_RESUME_SCROLL_TOP = 120;
const CLEAR_PROGRESS_THRESHOLD = 3;
const COMPLETE_PROGRESS_THRESHOLD = 98;
const POSITION_SAVE_DELAY = 250;
const FOCUSABLE_SELECTOR = [
	'a[href]',
	'button:not([disabled])',
	'summary',
	'input:not([disabled])',
	'select:not([disabled])',
	'textarea:not([disabled])',
	'iframe',
	'audio[controls]',
	'video[controls]',
	'[tabindex]:not([tabindex="-1"])',
].join( ',' );
const PREFERENCE_OPTIONS = {
	fontSize: [
		{ label: __( 'Small', 'wp-distraction-free-view' ), value: 'small' },
		{
			label: __( 'Default', 'wp-distraction-free-view' ),
			value: 'default',
		},
		{ label: __( 'Large', 'wp-distraction-free-view' ), value: 'large' },
	],
	theme: [
		{ label: __( 'Light', 'wp-distraction-free-view' ), value: 'light' },
		{ label: __( 'Dark', 'wp-distraction-free-view' ), value: 'dark' },
		{ label: __( 'Sepia', 'wp-distraction-free-view' ), value: 'sepia' },
	],
	width: [
		{ label: __( 'Narrow', 'wp-distraction-free-view' ), value: 'narrow' },
		{
			label: __( 'Default', 'wp-distraction-free-view' ),
			value: 'default',
		},
		{ label: __( 'Wide', 'wp-distraction-free-view' ), value: 'wide' },
	],
	lineHeight: [
		{
			label: __( 'Default', 'wp-distraction-free-view' ),
			value: 'default',
		},
		{
			label: __( 'Relaxed', 'wp-distraction-free-view' ),
			value: 'relaxed',
		},
		{
			label: __( 'Spacious', 'wp-distraction-free-view' ),
			value: 'spacious',
		},
	],
	paragraphSpacing: [
		{
			label: __( 'Default', 'wp-distraction-free-view' ),
			value: 'default',
		},
		{
			label: __( 'Relaxed', 'wp-distraction-free-view' ),
			value: 'relaxed',
		},
		{
			label: __( 'Spacious', 'wp-distraction-free-view' ),
			value: 'spacious',
		},
	],
};
const CONTENT_PREFERENCES = [
	{
		key: 'showMedia',
		control: 'media',
		label: __( 'Show images and media', 'wp-distraction-free-view' ),
	},
	{
		key: 'showEmbeds',
		control: 'embeds',
		label: __( 'Show embedded content', 'wp-distraction-free-view' ),
	},
	{
		key: 'showComments',
		control: 'comments',
		label: __( 'Show comments', 'wp-distraction-free-view' ),
	},
];
const SPEECH_BUTTON_COPY = {
	stopped: {
		label: __( 'Read aloud', 'wp-distraction-free-view' ),
	},
	playing: {
		label: __( 'Pause reading', 'wp-distraction-free-view' ),
	},
	paused: {
		label: __( 'Resume reading', 'wp-distraction-free-view' ),
	},
};
const createHeroIcon = ( paths ) =>
	createElement(
		SVG,
		{
			fill: 'none',
			xmlns: 'http://www.w3.org/2000/svg',
			stroke: 'currentColor',
			strokeLinecap: 'round',
			strokeLinejoin: 'round',
			strokeWidth: '1.5',
			viewBox: '0 0 24 24',
		},
		paths.map( ( path ) =>
			createElement( Path, {
				d: path,
				key: path,
			} )
		)
	);
const settingsIcon = createHeroIcon( [
	'M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.325.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.241-.438.613-.431.992a6.759 6.759 0 0 1 0 .255c-.007.378.138.75.43.991l1.005.828c.424.35.534.955.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.241.437-.613.43-.992a6.932 6.932 0 0 1 0-.255c.007-.378-.138-.75-.43-.991l-1.004-.828a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.087.22-.128.332-.183.582-.495.644-.869l.214-1.281Z',
	'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
] );
const printIcon = createHeroIcon( [
	'M6.72 13.829c-.24.03-.48.062-.72.096m.72-.096a42.415 42.415 0 0 1 10.56 0m-10.56 0L6.34 18m10.94-4.171c.24.03.48.062.72.096m-.72-.096L17.66 18m0 0 .229 2.523a1.125 1.125 0 0 1-1.12 1.227H7.231a1.125 1.125 0 0 1-1.12-1.227L6.34 18m11.318 0h1.091A2.25 2.25 0 0 0 21 15.75V9.456c0-1.081-.768-2.015-1.837-2.175a48.055 48.055 0 0 0-1.913-.247M6.34 18H5.25A2.25 2.25 0 0 1 3 15.75V9.456c0-1.081.768-2.015 1.837-2.175a48.041 48.041 0 0 1 1.913-.247m10.5 0a48.536 48.536 0 0 0-10.5 0m10.5 0V3.375c0-.621-.504-1.125-1.125-1.125h-8.25c-.621 0-1.125.504-1.125 1.125v3.659M18 10.5h.008v.008H18V10.5Z',
] );
const copyIcon = createHeroIcon( [
	'M15.75 17.25v3.375c0 .621-.504 1.125-1.125 1.125h-9.75a1.125 1.125 0 0 1-1.125-1.125V7.875c0-.621.504-1.125 1.125-1.125H6.75',
	'M8.25 3.75h10.875c.621 0 1.125.504 1.125 1.125v12.75c0 .621-.504 1.125-1.125 1.125H8.25a1.125 1.125 0 0 1-1.125-1.125V4.875c0-.621.504-1.125 1.125-1.125Z',
] );
const shareIcon = createHeroIcon( [
	'M7.217 10.907a2.25 2.25 0 1 0 0 2.186m0-2.186c.18.324.283.696.283 1.093s-.103.77-.283 1.093m0-2.186 9.566-5.314m-9.566 7.5 9.566 5.314m0 0a2.25 2.25 0 1 0 3.935 2.186 2.25 2.25 0 0 0-3.935-2.186Zm0-12.814a2.25 2.25 0 1 0 3.933-2.185 2.25 2.25 0 0 0-3.933 2.185Z',
] );
const closeIcon = createHeroIcon( [ 'M6 18 18 6M6 6l12 12' ] );
const tableOfContentsIcon = createHeroIcon( [
	'M8.25 6.75h12',
	'M8.25 12h12',
	'M8.25 17.25h12',
	'M3.75 6.75h.008v.008H3.75V6.75Z',
	'M3.75 12h.008v.008H3.75V12Z',
	'M3.75 17.25h.008v.008H3.75v-.008Z',
] );
const fullscreenIcon = createHeroIcon( [
	'M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9',
	'M20.25 3.75v4.5m0-4.5h-4.5m4.5 0L15 9',
	'M20.25 20.25v-4.5m0 4.5h-4.5m4.5 0L15 15',
	'M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15',
] );
const exitFullscreenIcon = createHeroIcon( [
	'M9 9V4.5M9 9H4.5M9 9 3.75 3.75',
	'M9 15v4.5M9 15H4.5M9 15l-5.25 5.25',
	'M15 9h4.5M15 9V4.5M15 9l5.25-5.25',
	'M15 15h4.5M15 15v4.5m0-4.5 5.25 5.25',
] );

const isEnabled = ( key ) => READER_CONFIG[ key ] !== false;
const isReaderResumeEnabled = () => READER_CONFIG.readerResumeEnabled === true;

const createReaderModeUrl = ( permalink ) => {
	if ( ! permalink ) {
		return '';
	}

	try {
		const url = new URL( permalink, window.location.href );
		url.searchParams.set( 'reader-mode', '1' );

		return url.toString();
	} catch {
		return '';
	}
};

const copyTextFallback = ( text ) =>
	new Promise( ( resolve, reject ) => {
		const textarea = document.createElement( 'textarea' );
		textarea.value = text;
		textarea.setAttribute( 'readonly', '' );
		textarea.style.position = 'fixed';
		textarea.style.top = '-1000px';
		textarea.style.opacity = '0';
		document.body.appendChild( textarea );
		textarea.select();

		try {
			if ( document.execCommand( 'copy' ) ) {
				resolve();
				return;
			}

			reject( new Error( 'Copy command was not available.' ) );
		} catch ( error ) {
			reject( error );
		} finally {
			textarea.remove();
		}
	} );

const copyTextToClipboard = ( text ) => {
	if ( navigator.clipboard?.writeText ) {
		return navigator.clipboard.writeText( text );
	}

	return copyTextFallback( text );
};

const supportsNativeShare = ( shareData ) => {
	if ( 'function' !== typeof navigator.share || ! shareData.url ) {
		return false;
	}

	if ( 'function' !== typeof navigator.canShare ) {
		return true;
	}

	try {
		return navigator.canShare( shareData );
	} catch {
		return false;
	}
};

const SCRIPT_BOOLEAN_ATTRIBUTES = [ 'async', 'defer', 'nomodule' ];

const createReaderScriptElement = ( script ) => {
	if ( ! script || 'object' !== typeof script ) {
		return null;
	}

	const element = document.createElement( 'script' );
	const attributes = script.attributes || {};

	Object.entries( attributes ).forEach( ( [ name, value ] ) => {
		if ( ! /^[a-z][a-z0-9:-]*$/i.test( name ) ) {
			return;
		}

		if ( SCRIPT_BOOLEAN_ATTRIBUTES.includes( name ) ) {
			element[ name ] = true;
			element.setAttribute( name, name );
			return;
		}

		element.setAttribute( name, String( value ) );
	} );

	if (
		script.src &&
		! Object.prototype.hasOwnProperty.call( attributes, 'async' )
	) {
		element.async = false;
	}

	if ( script.src ) {
		element.src = script.src;
	}

	if ( script.content ) {
		element.text = script.content;
	}

	return element.src || element.text ? element : null;
};

const getInteractiveRootElements = ( container ) =>
	Array.from( container.querySelectorAll( '[data-wp-interactive]' ) ).filter(
		( element ) => {
			const parentRoot = element.parentElement?.closest(
				'[data-wp-interactive]'
			);

			return ! parentRoot || ! container.contains( parentRoot );
		}
	);

const hasInteractivityImportMap = () => {
	const importMap = document.getElementById( 'wp-importmap' );

	if ( ! importMap?.textContent ) {
		return false;
	}

	try {
		const parsed = JSON.parse( importMap.textContent );

		return Boolean( parsed?.imports?.[ '@wordpress/interactivity' ] );
	} catch {
		return false;
	}
};

const hydrateReaderInteractivity = ( container ) => {
	if (
		! container ||
		! getInteractiveRootElements( container ).length ||
		! hasInteractivityImportMap()
	) {
		return null;
	}

	const module = document.createElement( 'script' );
	module.type = 'module';
	module.text = `
		import { privateApis } from '@wordpress/interactivity';

		const lock = 'I acknowledge that using private APIs means my theme or plugin will inevitably break in the next version of WordPress.';
		const { getRegionRootFragment, render, toVdom } = privateApis( lock );
		const container = document.querySelector( '.wpdfv-reader-modal .wpdfv-reader-content' );

		if ( container ) {
			Array.from( container.querySelectorAll( '[data-wp-interactive]' ) )
				.filter( ( element ) => {
					const parentRoot = element.parentElement?.closest( '[data-wp-interactive]' );
					return ! parentRoot || ! container.contains( parentRoot );
				} )
				.forEach( ( element ) => {
					try {
						render( toVdom( element ), getRegionRootFragment( element ) );
					} catch {}
				} );
		}
	`;

	document.body.appendChild( module );

	return module;
};

const normalizePreference = ( type, value, fallback ) => {
	const allowed = PREFERENCE_OPTIONS[ type ].map(
		( option ) => option.value
	);

	return allowed.includes( value ) ? value : fallback;
};

const getDefaultPreferences = () => ( {
	fontSize: normalizePreference(
		'fontSize',
		READER_CONFIG.defaultFontSize,
		'default'
	),
	theme: normalizePreference(
		'theme',
		READER_CONFIG.defaultReaderTheme,
		'light'
	),
	width: normalizePreference(
		'width',
		READER_CONFIG.defaultContentWidth,
		'default'
	),
	lineHeight: normalizePreference(
		'lineHeight',
		READER_CONFIG.defaultLineHeight,
		'default'
	),
	paragraphSpacing: normalizePreference(
		'paragraphSpacing',
		READER_CONFIG.defaultParagraphSpacing,
		'default'
	),
	showMedia: true,
	showEmbeds: true,
	showComments: true,
} );

const getStoredPreferences = () => {
	const storageKey =
		READER_CONFIG.preferencesStorageKey || DEFAULT_STORAGE_KEY;

	try {
		const stored = window.localStorage.getItem( storageKey );

		if ( ! stored ) {
			return {};
		}

		const parsed = JSON.parse( stored );
		if (
			! parsed ||
			typeof parsed !== 'object' ||
			Array.isArray( parsed )
		) {
			return {};
		}

		// Older versions stored every default on page load. Preserve only values
		// that differ from the original shipped defaults when ownership is unknown.
		const legacyDefaults = {
			fontSize: 'default',
			theme: 'light',
			width: 'default',
			lineHeight: 'default',
			paragraphSpacing: 'default',
			showMedia: true,
			showEmbeds: true,
			showComments: true,
		};
		const overrides = {};
		for ( const [ key, fallback ] of Object.entries( legacyDefaults ) ) {
			if ( ! Object.prototype.hasOwnProperty.call( parsed, key ) ) {
				continue;
			}
			if (
				typeof fallback === 'boolean' &&
				typeof parsed[ key ] !== 'boolean'
			) {
				continue;
			}
			const value =
				typeof fallback === 'boolean'
					? parsed[ key ]
					: normalizePreference( key, parsed[ key ], null );
			if ( value === null ) {
				continue;
			}
			if ( parsed.version === 2 || value !== fallback ) {
				overrides[ key ] = value;
			}
		}
		return overrides;
	} catch {
		return {};
	}
};

const getPositionsStorageKey = () =>
	READER_CONFIG.positionsStorageKey || DEFAULT_POSITIONS_STORAGE_KEY;

const getEmptyPositionStore = () => ( {
	entries: {},
} );

const normalizePositionStore = ( value ) => {
	if ( ! value || 'object' !== typeof value || ! value.entries ) {
		return getEmptyPositionStore();
	}

	return {
		entries:
			value.entries && 'object' === typeof value.entries
				? value.entries
				: {},
	};
};

const prunePositionStore = ( store, now = Date.now() ) => {
	const entries = Object.entries( store.entries || {} )
		.filter( ( [ postId, entry ] ) => {
			const updatedAt = Number( entry?.updatedAt );
			const scrollTop = Number( entry?.scrollTop );
			const progress = Number( entry?.progress );

			return (
				postId &&
				Number.isFinite( updatedAt ) &&
				now - updatedAt <= POSITION_MAX_AGE &&
				Number.isFinite( scrollTop ) &&
				scrollTop >= MIN_RESUME_SCROLL_TOP &&
				Number.isFinite( progress ) &&
				progress > CLEAR_PROGRESS_THRESHOLD &&
				progress < COMPLETE_PROGRESS_THRESHOLD
			);
		} )
		.sort(
			( a, b ) => Number( b[ 1 ].updatedAt ) - Number( a[ 1 ].updatedAt )
		)
		.slice( 0, MAX_POSITION_ENTRIES );

	return {
		entries: Object.fromEntries( entries ),
	};
};

const readPositionStore = () => {
	try {
		const stored = window.localStorage.getItem( getPositionsStorageKey() );
		const parsed = stored ? JSON.parse( stored ) : {};

		return prunePositionStore( normalizePositionStore( parsed ) );
	} catch {
		return getEmptyPositionStore();
	}
};

const writePositionStore = ( store ) => {
	try {
		window.localStorage.setItem(
			getPositionsStorageKey(),
			JSON.stringify( prunePositionStore( store ) )
		);
	} catch {
		// localStorage may be unavailable or full. Reader Mode continues without resume.
	}
};

const getStoredReaderPosition = ( postId ) => {
	if ( ! isReaderResumeEnabled() || ! postId ) {
		return null;
	}

	const store = readPositionStore();
	const entry = store.entries[ String( postId ) ];

	return entry
		? {
				scrollTop: Number( entry.scrollTop ),
				progress: Number( entry.progress ),
			}
		: null;
};

const saveReaderPosition = ( postId, scrollTop, progress ) => {
	if ( ! isReaderResumeEnabled() || ! postId ) {
		return;
	}

	const store = readPositionStore();
	const key = String( postId );

	if (
		scrollTop < MIN_RESUME_SCROLL_TOP ||
		progress <= CLEAR_PROGRESS_THRESHOLD ||
		progress >= COMPLETE_PROGRESS_THRESHOLD
	) {
		delete store.entries[ key ];
		writePositionStore( store );
		return;
	}

	store.entries[ key ] = {
		scrollTop: Math.round( scrollTop ),
		progress: Math.round( progress ),
		updatedAt: Date.now(),
	};

	writePositionStore( store );
};

const clearReaderPosition = ( postId ) => {
	if ( ! isReaderResumeEnabled() || ! postId ) {
		return;
	}

	const store = readPositionStore();
	delete store.entries[ String( postId ) ];
	writePositionStore( store );
};

const getFocusableElements = ( container ) =>
	Array.from( container.querySelectorAll( FOCUSABLE_SELECTOR ) ).filter(
		( element ) => {
			const ownerWindow = element.ownerDocument.defaultView;
			const style = ownerWindow?.getComputedStyle( element );

			return (
				element.tabIndex >= 0 &&
				! element.hidden &&
				! element.getAttribute( 'aria-hidden' ) &&
				'none' !== style?.display &&
				'hidden' !== style?.visibility &&
				element.getClientRects().length > 0
			);
		}
	);

const ReaderButton = forwardRef( function ReaderButtonWithRef(
	{
		ariaLabel,
		children,
		className = '',
		disabled = false,
		icon,
		isPressed,
		label,
		onClick,
		showTooltip = true,
		variant = 'secondary',
		...props
	},
	ref
) {
	const classes = [
		'components-button',
		`is-${ variant }`,
		icon && ! children ? 'has-icon' : '',
		className,
	]
		.filter( Boolean )
		.join( ' ' );
	const accessibleLabel = ariaLabel || label;

	return (
		<button
			ref={ ref }
			type="button"
			className={ classes }
			disabled={ disabled }
			aria-label={ accessibleLabel }
			aria-pressed={ isPressed }
			title={ showTooltip ? accessibleLabel : undefined }
			onClick={ onClick }
			{ ...props }
		>
			{ icon && (
				<span className="wpdfv-reader-button__icon">{ icon }</span>
			) }
			{ children && (
				<span className="wpdfv-reader-button__text">{ children }</span>
			) }
		</button>
	);
} );

const ReaderSpinner = () => (
	<span className="wpdfv-reader-spinner" aria-hidden="true" />
);

const ReaderNotice = ( { children, status = 'info' } ) => (
	<div
		className={ `wpdfv-reader-notice wpdfv-reader-notice--${ status }` }
		role={ 'error' === status ? 'alert' : 'status' }
	>
		{ children }
	</div>
);

const ReaderResumePrompt = ( { progress, onResume, onDismiss } ) => (
	<div className="wpdfv-reader-resume" role="status">
		<p>
			{ sprintf(
				/* translators: %d: Saved Reader Mode progress percentage. */
				__( 'Resume from %d%%?', 'wp-distraction-free-view' ),
				Math.round( progress )
			) }
		</p>
		<div className="wpdfv-reader-resume__actions">
			<ReaderButton variant="primary" onClick={ onResume }>
				{ __( 'Resume reading', 'wp-distraction-free-view' ) }
			</ReaderButton>
			<ReaderButton variant="secondary" onClick={ onDismiss }>
				{ __( 'Start over', 'wp-distraction-free-view' ) }
			</ReaderButton>
		</div>
	</div>
);

const ReaderDialog = ( {
	bodyOpenClassName,
	children,
	className,
	closeButtonLabel,
	headerActions,
	onRequestClose,
	title,
} ) => {
	const dialogRef = useRef( null );
	const contentRef = useRef( null );
	const titleId = 'wpdfv-reader-modal-title';
	const previouslyFocusedRef = useRef( null );

	useEffect( () => {
		const ownerDocument = dialogRef.current?.ownerDocument || document;

		previouslyFocusedRef.current = ownerDocument.activeElement;
		ownerDocument.body.classList.add( bodyOpenClassName );
		( contentRef.current || dialogRef.current )?.focus( {
			preventScroll: true,
		} );

		return () => {
			ownerDocument.body.classList.remove( bodyOpenClassName );

			if (
				previouslyFocusedRef.current &&
				ownerDocument.contains( previouslyFocusedRef.current )
			) {
				previouslyFocusedRef.current.focus();
			}
		};
	}, [ bodyOpenClassName ] );

	useEffect( () => {
		const ownerDocument = dialogRef.current?.ownerDocument || document;
		const handleKeyDown = ( event ) => {
			if ( 'Escape' === event.key ) {
				event.preventDefault();
				const menu = dialogRef.current?.querySelector(
					'.wpdfv-reader-mobile-actions[open]'
				);
				if ( menu && menu.getClientRects().length > 0 ) {
					menu.open = false;
					menu.querySelector( 'summary' )?.focus();
					return;
				}
				onRequestClose();
				return;
			}

			if ( 'Tab' !== event.key || ! dialogRef.current ) {
				return;
			}

			const focusable = getFocusableElements( dialogRef.current );

			if ( 0 === focusable.length ) {
				event.preventDefault();
				dialogRef.current.focus();
				return;
			}

			const first = focusable[ 0 ];
			const last = focusable[ focusable.length - 1 ];
			const activeElement = ownerDocument.activeElement;

			if ( ! focusable.includes( activeElement ) ) {
				event.preventDefault();
				( event.shiftKey ? last : first ).focus();
				return;
			}

			if ( event.shiftKey && activeElement === first ) {
				event.preventDefault();
				last.focus();
				return;
			}

			if ( ! event.shiftKey && activeElement === last ) {
				event.preventDefault();
				first.focus();
			}
		};

		const handlePointerDown = ( event ) => {
			const menu = dialogRef.current?.querySelector(
				'.wpdfv-reader-mobile-actions[open]'
			);
			if ( menu && ! menu.contains( event.target ) ) {
				menu.open = false;
			}
		};

		ownerDocument.addEventListener( 'keydown', handleKeyDown );
		ownerDocument.addEventListener( 'pointerdown', handlePointerDown );

		return () => {
			ownerDocument.removeEventListener( 'keydown', handleKeyDown );
			ownerDocument.removeEventListener(
				'pointerdown',
				handlePointerDown
			);
		};
	}, [ onRequestClose ] );

	return (
		<div className="components-modal__screen-overlay">
			<div
				ref={ dialogRef }
				className={ className }
				role="dialog"
				aria-modal="true"
				aria-labelledby={ titleId }
				tabIndex="-1"
			>
				<div className="components-modal__header">
					<div className="components-modal__header-heading-container">
						<h1
							className="components-modal__header-heading"
							id={ titleId }
						>
							{ title }
						</h1>
					</div>
					{ headerActions }
					<ReaderButton
						variant="link"
						icon={ closeIcon }
						label={ closeButtonLabel }
						showTooltip={ false }
						className="wpdfv-reader-close-desktop"
						onClick={ onRequestClose }
					/>
					<ReaderButton
						variant="link"
						icon={ closeIcon }
						ariaLabel={ sprintf(
							/* translators: %1$s: Close button text. %2$s: The site's configured exit label. */
							__( '%1$s: %2$s', 'wp-distraction-free-view' ),
							__( 'Close', 'wp-distraction-free-view' ),
							closeButtonLabel
						) }
						showTooltip={ false }
						className="wpdfv-reader-close wpdfv-reader-close-mobile has-icon"
						onClick={ onRequestClose }
					>
						{ __( 'Close', 'wp-distraction-free-view' ) }
					</ReaderButton>
				</div>
				<div
					ref={ contentRef }
					className="components-modal__content"
					tabIndex="-1"
				>
					{ children }
				</div>
			</div>
		</div>
	);
};

const PreferenceGroup = ( { label, options, value, onChange } ) => (
	<fieldset className="wpdfv-reader-preference-group">
		<legend>{ label }</legend>
		<div
			className="components-button-group"
			role="group"
			aria-label={ label }
		>
			{ options.map( ( option ) => (
				<ReaderButton
					key={ option.value }
					variant={ value === option.value ? 'primary' : 'secondary' }
					isPressed={ value === option.value }
					onClick={ () => onChange( option.value ) }
				>
					{ option.label }
				</ReaderButton>
			) ) }
		</div>
	</fieldset>
);

const PreferenceControls = ( { preferences, onChange } ) => (
	<div className="wpdfv-reader-preferences">
		<PreferenceGroup
			label={ __( 'Font size', 'wp-distraction-free-view' ) }
			options={ PREFERENCE_OPTIONS.fontSize }
			value={ preferences.fontSize }
			onChange={ ( value ) => onChange( 'fontSize', value ) }
		/>
		<PreferenceGroup
			label={ __( 'Theme', 'wp-distraction-free-view' ) }
			options={ PREFERENCE_OPTIONS.theme }
			value={ preferences.theme }
			onChange={ ( value ) => onChange( 'theme', value ) }
		/>
		<PreferenceGroup
			label={ __( 'Content width', 'wp-distraction-free-view' ) }
			options={ PREFERENCE_OPTIONS.width }
			value={ preferences.width }
			onChange={ ( value ) => onChange( 'width', value ) }
		/>
		<PreferenceGroup
			label={ __( 'Line height', 'wp-distraction-free-view' ) }
			options={ PREFERENCE_OPTIONS.lineHeight }
			value={ preferences.lineHeight }
			onChange={ ( value ) => onChange( 'lineHeight', value ) }
		/>
		<PreferenceGroup
			label={ __( 'Paragraph spacing', 'wp-distraction-free-view' ) }
			options={ PREFERENCE_OPTIONS.paragraphSpacing }
			value={ preferences.paragraphSpacing }
			onChange={ ( value ) => onChange( 'paragraphSpacing', value ) }
		/>
	</div>
);

const ContentPreferenceControls = ( { preferences, onChange } ) => {
	const controls = READER_CONFIG.readerContentControls || {};
	const available = CONTENT_PREFERENCES.filter(
		( preference ) => controls[ preference.control ] !== false
	);

	if ( 0 === available.length ) {
		return null;
	}

	return (
		<fieldset className="wpdfv-reader-content-preferences">
			<legend>
				{ __( 'Content visibility', 'wp-distraction-free-view' ) }
			</legend>
			{ available.map( ( preference ) => (
				<label
					className="wpdfv-reader-content-preferences__item"
					htmlFor={ 'wpdfv-reader-pref-' + preference.key }
					key={ preference.key }
				>
					<input
						id={ 'wpdfv-reader-pref-' + preference.key }
						type="checkbox"
						checked={ preferences[ preference.key ] }
						onChange={ ( event ) =>
							onChange( preference.key, event.target.checked )
						}
					/>
					<span>{ preference.label }</span>
				</label>
			) ) }
		</fieldset>
	);
};

const getEffectiveContentPreferences = ( preferences ) => {
	const effective = { ...preferences };
	const controls = READER_CONFIG.readerContentControls || {};
	const panelEnabled = isEnabled( 'preferenceControlsEnabled' );

	CONTENT_PREFERENCES.forEach( ( { key, control } ) => {
		if ( ! panelEnabled || controls[ control ] === false ) {
			effective[ key ] = true;
		}
	} );

	return effective;
};

const ReaderTableOfContents = ( { items, onNavigate } ) => (
	<nav
		className="wpdfv-reader-toc"
		aria-label={ __( 'Table of contents', 'wp-distraction-free-view' ) }
	>
		<div className="wpdfv-reader-toc__heading">
			<span aria-hidden="true">{ tableOfContentsIcon }</span>
			<h2>{ __( 'Contents', 'wp-distraction-free-view' ) }</h2>
		</div>
		<ol>
			{ items.map( ( item ) => (
				<li
					key={ item.id }
					className={ `wpdfv-reader-toc__item wpdfv-reader-toc__item--level-${ item.level }` }
				>
					<a
						href={ `#${ item.id }` }
						onClick={ ( event ) => {
							event.preventDefault();
							onNavigate( item.id );
						} }
					>
						{ item.text }
					</a>
				</li>
			) ) }
		</ol>
	</nav>
);

const DEFAULT_CONTENT_SELECTORS = {
	media: [ 'img', 'picture', 'video', 'audio' ],
	embeds: [
		'.wp-block-embed',
		'.wp-embed',
		'iframe.wpdfv-reader-provider-embed',
	],
	comments: [ '.wp-block-comments', '#comments', '.comments-area' ],
	protected: [],
};

const queryReaderElements = ( container, selectors ) => {
	const elements = new Set();

	( Array.isArray( selectors ) ? selectors : [] ).forEach( ( selector ) => {
		if ( 'string' !== typeof selector || ! selector.trim() ) {
			return;
		}

		try {
			container
				.querySelectorAll( selector )
				.forEach( ( element ) => elements.add( element ) );
		} catch {
			// A custom selector must not break the reader controls.
		}
	} );

	return [ ...elements ];
};

const getReaderAccessibleName = ( element, container ) => {
	const labelledBy = element.getAttribute( 'aria-labelledby' );
	if ( labelledBy ) {
		const labels = labelledBy
			.trim()
			.split( /\s+/ )
			.map( ( id ) =>
				[ ...container.querySelectorAll( '[id]' ) ]
					.find( ( candidate ) => candidate.id === id )
					?.textContent?.trim()
			)
			.filter( Boolean );
		if ( labels.length ) {
			return labels.join( ' ' );
		}
	}

	return (
		element.getAttribute( 'aria-label' )?.trim() ||
		( 'IMG' === element.tagName
			? element.getAttribute( 'alt' )?.trim()
			: '' ) ||
		element.getAttribute( 'title' )?.trim() ||
		''
	);
};

const getReaderAlternative = ( element, category ) => {
	const container = element.closest( '.wpdfv-reader-content' ) || element;
	const caption = element.querySelector( 'figcaption' )?.textContent?.trim();
	const label =
		getReaderAccessibleName( element, container ) ||
		[
			...element.querySelectorAll(
				'img, iframe, video, audio, object, embed'
			),
		]
			.map( ( media ) => getReaderAccessibleName( media, container ) )
			.find( Boolean );
	const text = [ label, caption ].filter( Boolean );

	if ( ! text.length ) {
		text.push( element.textContent?.trim() );
	}

	return (
		[ ...new Set( text.filter( Boolean ) ) ].join( '; ' ) ||
		( 'media' === category
			? __( 'Media hidden', 'wp-distraction-free-view' )
			: __( 'Embedded content hidden', 'wp-distraction-free-view' ) )
	);
};

const applyReaderContentPreferences = ( container, preferences ) => {
	const selectors = {
		...DEFAULT_CONTENT_SELECTORS,
		...( READER_CONFIG.contentSelectors || {} ),
	};
	const protectedElements = queryReaderElements(
		container,
		selectors.protected
	);
	const protectedSet = new Set( protectedElements );
	const protectedAncestors = new Set();
	protectedElements.forEach( ( element ) => {
		for (
			let ancestor = element;
			ancestor && ancestor !== container;
			ancestor = ancestor.parentElement
		) {
			protectedAncestors.add( ancestor );
		}
	} );

	[ 'media', 'embeds', 'comments' ].forEach( ( category ) => {
		const hiddenClass = `wpdfv-reader-hidden-${ category }`;
		container
			.querySelectorAll( `.${ hiddenClass }` )
			.forEach( ( element ) => element.classList.remove( hiddenClass ) );

		const preferenceKey = {
			media: 'showMedia',
			embeds: 'showEmbeds',
			comments: 'showComments',
		}[ category ];
		if ( preferences[ preferenceKey ] ) {
			return;
		}

		const candidates = queryReaderElements(
			container,
			selectors[ category ]
		);
		const candidateSet = new Set( candidates );
		candidates.forEach( ( element ) => {
			if ( protectedAncestors.has( element ) ) {
				return;
			}
			for (
				let ancestor = element.parentElement;
				ancestor && ancestor !== container;
				ancestor = ancestor.parentElement
			) {
				if (
					candidateSet.has( ancestor ) ||
					protectedSet.has( ancestor )
				) {
					return;
				}
			}

			element.classList.add( hiddenClass );
			if ( 'comments' === category ) {
				return;
			}

			let alternative = element.nextElementSibling;
			if (
				! alternative?.classList.contains(
					`wpdfv-reader-alternative--${ category }`
				)
			) {
				alternative = document.createElement( 'span' );
				alternative.className = `wpdfv-reader-alternative wpdfv-reader-alternative--${ category }`;
				element.insertAdjacentElement( 'afterend', alternative );
			}
			alternative.textContent = getReaderAlternative( element, category );
		} );
	} );
};

const normalizeSpeechLanguage = ( language ) =>
	'string' === typeof language
		? language.trim().replace( /_/g, '-' ).toLowerCase()
		: '';

const getLocalSpeechVoice = ( voices, language ) => {
	const normalizedLanguage = normalizeSpeechLanguage( language );
	if ( ! normalizedLanguage || ! Array.isArray( voices ) ) {
		return null;
	}

	const localVoices = voices.filter(
		( voice ) => voice.localService === true
	);
	const exact = localVoices.find(
		( voice ) =>
			normalizeSpeechLanguage( voice.lang ) === normalizedLanguage
	);
	if ( exact ) {
		return exact;
	}

	const primaryLanguage = normalizedLanguage.split( '-' )[ 0 ];
	if ( ! /^[a-z]{2,8}$/.test( primaryLanguage ) ) {
		return null;
	}

	return (
		localVoices.find(
			( voice ) =>
				normalizeSpeechLanguage( voice.lang ).split( '-' )[ 0 ] ===
				primaryLanguage
		) || null
	);
};

const getReaderSpeechLanguage = ( container ) =>
	container?.getAttribute( 'lang' ) ||
	container?.firstElementChild?.getAttribute( 'lang' ) ||
	container?.firstElementChild?.firstElementChild?.getAttribute( 'lang' ) ||
	container
		?.querySelector( 'article[lang], .wp-block-post-content[lang]' )
		?.getAttribute( 'lang' ) ||
	document.documentElement.lang;

const ReaderApp = () => {
	const [ isOpen, setIsOpen ] = useState( false );
	const [ isLoading, setIsLoading ] = useState( false );
	const [ isSettingsOpen, setIsSettingsOpen ] = useState( false );
	const mobileActionsRef = useRef( null );
	const [ isFullscreen, setIsFullscreen ] = useState( false );
	const [ error, setError ] = useState( '' );
	const [ title, setTitle ] = useState( '' );
	const [ permalink, setPermalink ] = useState( '' );
	const [ content, setContent ] = useState( '' );
	const [ scripts, setScripts ] = useState( [] );
	const [ tocItems, setTocItems ] = useState( [] );
	const [ readingTime, setReadingTime ] = useState( null );
	const [ progress, setProgress ] = useState( 0 );
	const [ currentPostId, setCurrentPostId ] = useState( '' );
	const [ resumePosition, setResumePosition ] = useState( null );
	const pendingPositionRef = useRef( null );
	const [ preferenceOverrides, setPreferenceOverrides ] =
		useState( getStoredPreferences );
	const preferences = useMemo(
		() => ( { ...getDefaultPreferences(), ...preferenceOverrides } ),
		[ preferenceOverrides ]
	);
	const effectiveContentPreferences = useMemo(
		() => getEffectiveContentPreferences( preferences ),
		[ preferences ]
	);
	const [ speechStatus, setSpeechStatus ] = useState( 'stopped' );
	const [ localVoice, setLocalVoice ] = useState( null );
	const [ speechLanguage, setSpeechLanguage ] = useState(
		document.documentElement.lang
	);
	const [ linkFeedback, setLinkFeedback ] = useState( null );
	const contentRef = useRef( null );
	const activeRequestRef = useRef( null );
	const utteranceRef = useRef( null );
	const scriptNodesRef = useRef( [] );
	const feedbackTimeoutRef = useRef( null );
	const readerModeUrl = useMemo(
		() => createReaderModeUrl( permalink ),
		[ permalink ]
	);
	const shareData = useMemo(
		() => ( {
			title: title || __( 'Reader Mode', 'wp-distraction-free-view' ),
			url: readerModeUrl,
		} ),
		[ readerModeUrl, title ]
	);
	const canNativeShare = supportsNativeShare( shareData );
	const hasSpeechSynthesis =
		READER_CONFIG.readAloudEnabled === true &&
		'undefined' !== typeof window &&
		'function' === typeof window.SpeechSynthesisUtterance &&
		'function' === typeof window.speechSynthesis?.getVoices;
	const canReadAloud = hasSpeechSynthesis && !! localVoice;

	useEffect( () => {
		if ( isOpen && ! isLoading && contentRef.current ) {
			setSpeechLanguage( getReaderSpeechLanguage( contentRef.current ) );
		}
	}, [ isOpen, isLoading, content ] );

	useEffect( () => {
		if ( ! hasSpeechSynthesis ) {
			return undefined;
		}

		const synthesis = window.speechSynthesis;
		const refreshLocalVoice = () => {
			setLocalVoice(
				getLocalSpeechVoice( synthesis.getVoices(), speechLanguage )
			);
		};

		refreshLocalVoice();
		synthesis.addEventListener( 'voiceschanged', refreshLocalVoice );
		return () =>
			synthesis.removeEventListener( 'voiceschanged', refreshLocalVoice );
	}, [ hasSpeechSynthesis, speechLanguage ] );
	const modalClassName = useMemo(
		() =>
			[
				'wpdfv-reader-modal',
				`wpdfv-reader-modal--font-${ preferences.fontSize }`,
				`wpdfv-reader-modal--theme-${ preferences.theme }`,
				`wpdfv-reader-modal--width-${ preferences.width }`,
				`wpdfv-reader-modal--line-height-${ preferences.lineHeight }`,
				`wpdfv-reader-modal--paragraph-spacing-${ preferences.paragraphSpacing }`,
			].join( ' ' ),
		[ preferences ]
	);

	const savePreference = ( key, value ) => {
		const storageKey =
			READER_CONFIG.preferencesStorageKey || DEFAULT_STORAGE_KEY;
		const next = { ...preferenceOverrides, [ key ]: value };
		setPreferenceOverrides( next );
		try {
			window.localStorage.setItem(
				storageKey,
				JSON.stringify( { ...next, version: 2 } )
			);
		} catch {
			// localStorage may be unavailable in private browsing contexts.
		}
	};

	useEffect( () => {
		if ( ! isOpen ) {
			return undefined;
		}

		document.documentElement.classList.add(
			'wpdfv-reader-modal-open',
			'wpdfv-reader-mode-active'
		);
		document.body.classList.add( 'wpdfv-reader-mode-active' );

		return () => {
			document.documentElement.classList.remove(
				'wpdfv-reader-modal-open',
				'wpdfv-reader-mode-active'
			);
			document.body.classList.remove( 'wpdfv-reader-mode-active' );
		};
	}, [ isOpen ] );

	useEffect( () => {
		if ( feedbackTimeoutRef.current ) {
			window.clearTimeout( feedbackTimeoutRef.current );
			feedbackTimeoutRef.current = null;
		}

		if ( ! linkFeedback ) {
			return undefined;
		}

		feedbackTimeoutRef.current = window.setTimeout( () => {
			setLinkFeedback( null );
			feedbackTimeoutRef.current = null;
		}, 5000 );

		return () => {
			if ( feedbackTimeoutRef.current ) {
				window.clearTimeout( feedbackTimeoutRef.current );
				feedbackTimeoutRef.current = null;
			}
		};
	}, [ linkFeedback ] );

	useEffect(
		() => () => {
			if ( utteranceRef.current ) {
				window.speechSynthesis?.cancel();
				utteranceRef.current = null;
			}
		},
		[]
	);

	useEffect( () => {
		if ( ! isOpen ) {
			setIsFullscreen( false );
			return undefined;
		}

		const handleFullscreenChange = () => {
			setIsFullscreen(
				document.fullscreenElement?.classList?.contains(
					'wpdfv-reader-modal'
				) || false
			);
		};

		document.addEventListener( 'fullscreenchange', handleFullscreenChange );
		handleFullscreenChange();

		return () =>
			document.removeEventListener(
				'fullscreenchange',
				handleFullscreenChange
			);
	}, [ isOpen ] );

	useEffect( () => {
		if ( ! isOpen ) {
			setProgress( 0 );
			return undefined;
		}

		const scrollContainer = document.querySelector(
			'.wpdfv-reader-modal .components-modal__content'
		);

		if ( ! scrollContainer ) {
			return undefined;
		}

		let saveTimer = null;
		const flushPosition = () => {
			window.clearTimeout( saveTimer );
			saveTimer = null;
			if ( pendingPositionRef.current ) {
				saveReaderPosition(
					currentPostId,
					...pendingPositionRef.current
				);
				pendingPositionRef.current = null;
			}
		};
		const updateProgress = ( shouldPersist = false ) => {
			const scrollable =
				scrollContainer.scrollHeight - scrollContainer.clientHeight;
			const nextProgress =
				scrollable > 0
					? ( scrollContainer.scrollTop / scrollable ) * 100
					: 100;
			const normalizedProgress = Math.min(
				100,
				Math.max( 0, nextProgress )
			);

			if ( isEnabled( 'readingProgressEnabled' ) ) {
				setProgress( normalizedProgress );
			}

			if ( shouldPersist && isReaderResumeEnabled() && currentPostId ) {
				pendingPositionRef.current = [
					scrollContainer.scrollTop,
					normalizedProgress,
				];
				if ( ! saveTimer ) {
					saveTimer = window.setTimeout(
						flushPosition,
						POSITION_SAVE_DELAY
					);
				}
			}
		};

		updateProgress();
		const handleScroll = () => updateProgress( true );
		const handleResize = () => updateProgress();

		scrollContainer.addEventListener( 'scroll', handleScroll, {
			passive: true,
		} );
		window.addEventListener( 'resize', handleResize );
		window.addEventListener( 'pagehide', flushPosition );

		return () => {
			flushPosition();
			scrollContainer.removeEventListener( 'scroll', handleScroll );
			window.removeEventListener( 'resize', handleResize );
			window.removeEventListener( 'pagehide', flushPosition );
		};
	}, [ isOpen, content, currentPostId ] );

	useEffect( () => {
		if ( ! isOpen || isLoading || error || ! content || ! currentPostId ) {
			setResumePosition( null );
			return undefined;
		}

		setResumePosition( getStoredReaderPosition( currentPostId ) );

		return undefined;
	}, [ isOpen, isLoading, error, content, currentPostId ] );

	useEffect( () => {
		if ( ! isOpen ) {
			return undefined;
		}

		const overlay = document
			.querySelector( '.wpdfv-reader-modal' )
			?.closest( '.components-modal__screen-overlay' );

		if (
			overlay?.parentNode === document.body &&
			overlay !== document.body.firstChild
		) {
			document.body.insertBefore( overlay, document.body.firstChild );
		}

		return undefined;
	}, [ isOpen, content ] );

	useEffect( () => {
		scriptNodesRef.current.forEach( ( node ) => node.remove() );
		scriptNodesRef.current = [];

		if (
			! isOpen ||
			isLoading ||
			error ||
			! content ||
			! contentRef.current ||
			! Array.isArray( scripts )
		) {
			return undefined;
		}

		const nodes = scripts
			.map( createReaderScriptElement )
			.filter( Boolean );

		nodes.forEach( ( node ) => contentRef.current.appendChild( node ) );
		scriptNodesRef.current = nodes;

		return () => {
			nodes.forEach( ( node ) => node.remove() );
			scriptNodesRef.current = scriptNodesRef.current.filter(
				( node ) => ! nodes.includes( node )
			);
		};
	}, [ isOpen, isLoading, error, content, scripts ] );

	useEffect( () => {
		if (
			! isOpen ||
			isLoading ||
			error ||
			! content ||
			! contentRef.current
		) {
			return undefined;
		}

		const hydrationModule = hydrateReaderInteractivity(
			contentRef.current
		);

		return () => hydrationModule?.remove();
	}, [ isOpen, isLoading, error, content ] );

	useEffect( () => {
		if ( isOpen && ! isLoading && ! error && contentRef.current ) {
			applyReaderContentPreferences(
				contentRef.current,
				effectiveContentPreferences
			);
		}
	}, [ isOpen, isLoading, error, content, effectiveContentPreferences ] );

	const updatePreference = ( key, value ) => {
		savePreference(
			key,
			normalizePreference( key, value, preferences[ key ] )
		);
	};

	const stopReadAloud = useCallback( () => {
		if ( utteranceRef.current && window.speechSynthesis ) {
			window.speechSynthesis.cancel();
		}

		utteranceRef.current = null;
		setSpeechStatus( 'stopped' );
	}, [] );

	const startReadAloud = () => {
		const text = contentRef.current?.innerText?.trim();
		const voice = getLocalSpeechVoice(
			window.speechSynthesis?.getVoices(),
			getReaderSpeechLanguage( contentRef.current )
		);

		if ( ! canReadAloud || ! voice || ! text ) {
			return;
		}

		stopReadAloud();
		const utterance = new window.SpeechSynthesisUtterance( text );
		utterance.voice = voice;
		utterance.lang = voice.lang;
		utterance.onstart = () => setSpeechStatus( 'playing' );
		utterance.onend = () => {
			if ( utteranceRef.current === utterance ) {
				utteranceRef.current = null;
				setSpeechStatus( 'stopped' );
			}
		};
		utterance.onerror = () => {
			if ( utteranceRef.current === utterance ) {
				utteranceRef.current = null;
				setSpeechStatus( 'stopped' );
			}
		};
		utteranceRef.current = utterance;
		window.speechSynthesis.speak( utterance );
	};

	const toggleReadAloud = () => {
		if ( 'playing' === speechStatus ) {
			window.speechSynthesis.pause();
			setSpeechStatus( 'paused' );
		} else if ( 'paused' === speechStatus ) {
			window.speechSynthesis.resume();
			setSpeechStatus( 'playing' );
		} else {
			startReadAloud();
		}
	};

	const cancelActiveRequest = useCallback( () => {
		const activeRequest = activeRequestRef.current;

		activeRequestRef.current = null;

		if ( activeRequest && activeRequest.controller ) {
			activeRequest.controller.abort();
		}
	}, [] );

	const closeReader = useCallback( () => {
		cancelActiveRequest();
		stopReadAloud();
		setIsOpen( false );
		setIsSettingsOpen( false );
		setIsFullscreen( false );
		setError( '' );
		setScripts( [] );
		setTocItems( [] );
		setResumePosition( null );
		setLinkFeedback( null );
	}, [ cancelActiveRequest, stopReadAloud ] );

	const openReader = useCallback(
		( postId ) => {
			const normalizedPostId =
				'number' === typeof postId &&
				Number.isSafeInteger( postId ) &&
				postId > 0
					? String( postId )
					: postId;
			const isCanonicalPostId =
				'string' === typeof normalizedPostId &&
				/^[1-9]/.test( normalizedPostId ) &&
				! /[^0-9]/.test( normalizedPostId );

			if ( ! isCanonicalPostId ) {
				return;
			}

			// Each open owns its response lifecycle; any older request is
			// invalidated and aborted where supported.
			cancelActiveRequest();
			const request = {
				controller:
					'undefined' !== typeof window.AbortController
						? new window.AbortController()
						: null,
			};
			const isCurrent = () => activeRequestRef.current === request;

			activeRequestRef.current = request;

			stopReadAloud();
			setIsOpen( true );
			setIsLoading( true );
			setError( '' );
			setTitle( '' );
			setPermalink( '' );
			setContent( '' );
			setScripts( [] );
			setTocItems( [] );
			setReadingTime( null );
			setCurrentPostId( normalizedPostId );
			setResumePosition( null );
			setIsSettingsOpen( false );
			setProgress( 0 );
			setLinkFeedback( null );

			apiFetch( {
				path: `${ CONTENT_PATH }${ normalizedPostId }`,
				signal: request.controller
					? request.controller.signal
					: undefined,
			} )
				.then( ( response ) => {
					if ( ! isCurrent() ) {
						return;
					}

					setTitle( response.title );
					setPermalink( response.permalink || '' );
					setContent( response.content );
					setScripts(
						Array.isArray( response.scripts )
							? response.scripts
							: []
					);
					setTocItems(
						Array.isArray( response.toc ) ? response.toc : []
					);
					setReadingTime( response.readingTime );
				} )
				.catch( () => {
					// Superseded or intentionally cancelled requests are not failures.
					if ( ! isCurrent() ) {
						return;
					}

					setError(
						__(
							'This content could not be loaded in Reader Mode.',
							'wp-distraction-free-view'
						)
					);
				} )
				.finally( () => {
					if ( isCurrent() ) {
						activeRequestRef.current = null;
						setIsLoading( false );
					}
				} );
		},
		[ cancelActiveRequest, stopReadAloud ]
	);

	useEffect( () => {
		const handleClick = ( event ) => {
			const trigger = event.target.closest( '.wpdfv-fullscreen-btn' );

			if ( ! trigger ) {
				return;
			}

			event.preventDefault();
			openReader( trigger.dataset.postId );
		};

		document.addEventListener( 'click', handleClick );

		return () => document.removeEventListener( 'click', handleClick );
	}, [ openReader ] );

	useEffect( () => {
		if ( ! READER_CONFIG.autoOpen || ! READER_CONFIG.currentPostId ) {
			return;
		}

		openReader( READER_CONFIG.currentPostId );
	}, [ openReader ] );

	const resumeReading = () => {
		const scrollContainer = document.querySelector(
			'.wpdfv-reader-modal .components-modal__content'
		);

		if ( ! scrollContainer || ! resumePosition ) {
			return;
		}

		scrollContainer.scrollTo( {
			top: resumePosition.scrollTop,
			behavior: window.matchMedia?.( '(prefers-reduced-motion: reduce)' )
				.matches
				? 'instant'
				: 'smooth',
		} );
		setResumePosition( null );
	};

	const dismissResume = () => {
		pendingPositionRef.current = null;
		clearReaderPosition( currentPostId );
		setResumePosition( null );
	};

	const toggleFullscreen = () => {
		const modal = document.querySelector( '.wpdfv-reader-modal' );

		if ( ! document.fullscreenElement && modal?.requestFullscreen ) {
			modal.requestFullscreen();
			return;
		}

		if ( document.fullscreenElement && document.exitFullscreen ) {
			document.exitFullscreen();
		}
	};

	const printReader = () => {
		window.print();
	};

	const copyReaderModeLink = () => {
		if ( ! readerModeUrl ) {
			setLinkFeedback( {
				status: 'error',
				message: __(
					'Reader Mode link is not available yet.',
					'wp-distraction-free-view'
				),
			} );
			return;
		}

		copyTextToClipboard( readerModeUrl )
			.then( () => {
				setLinkFeedback( {
					status: 'success',
					message: __(
						'Reader Mode link copied.',
						'wp-distraction-free-view'
					),
				} );
			} )
			.catch( () => {
				setLinkFeedback( {
					status: 'error',
					message: __(
						'Reader Mode link could not be copied.',
						'wp-distraction-free-view'
					),
				} );
			} );
	};

	const shareReaderModeLink = () => {
		if ( ! canNativeShare || ! readerModeUrl ) {
			return;
		}

		navigator
			.share( shareData )
			.then( () => {
				setLinkFeedback( {
					status: 'success',
					message: __(
						'Reader Mode link shared.',
						'wp-distraction-free-view'
					),
				} );
			} )
			.catch( ( shareError ) => {
				if ( 'AbortError' === shareError?.name ) {
					return;
				}

				setLinkFeedback( {
					status: 'error',
					message: __(
						'Reader Mode link could not be shared.',
						'wp-distraction-free-view'
					),
				} );
			} );
	};

	const navigateToHeading = ( headingId ) => {
		const target = Array.from(
			contentRef.current?.querySelectorAll(
				'h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]'
			) || []
		).find( ( heading ) => heading.id === headingId );

		if ( ! target || ! contentRef.current?.contains( target ) ) {
			return;
		}

		target.setAttribute( 'tabindex', '-1' );
		target.focus( { preventScroll: true } );
		target.scrollIntoView( {
			block: 'start',
			behavior: window.matchMedia?.( '(prefers-reduced-motion: reduce)' )
				.matches
				? 'instant'
				: 'smooth',
		} );
	};

	const showReadingTime =
		isEnabled( 'readingTimeEnabled' ) &&
		! isLoading &&
		! error &&
		readingTime?.label;
	const showTableOfContents =
		isEnabled( 'readerTocEnabled' ) &&
		! isLoading &&
		! error &&
		tocItems.length > 1;
	const showPreferenceControls = isEnabled( 'preferenceControlsEnabled' );
	const readerContentClassName = [
		'wpdfv-reader-content',
		! effectiveContentPreferences.showMedia &&
			'wpdfv-reader-content--hide-media',
		! effectiveContentPreferences.showEmbeds &&
			'wpdfv-reader-content--hide-embeds',
		! effectiveContentPreferences.showComments &&
			'wpdfv-reader-content--hide-comments',
	]
		.filter( Boolean )
		.join( ' ' );
	const speechButtonLabel =
		SPEECH_BUTTON_COPY[ speechStatus ]?.label ||
		SPEECH_BUTTON_COPY.stopped.label;
	const closeMobileActions = () => {
		if ( mobileActionsRef.current ) {
			mobileActionsRef.current.open = false;
			mobileActionsRef.current.querySelector( 'summary' )?.focus();
		}
	};
	const runMobileAction = ( action ) => {
		action();
		closeMobileActions();
	};

	return (
		isOpen && (
			<ReaderDialog
				bodyOpenClassName="wpdfv-reader-modal-open"
				className={ modalClassName }
				closeButtonLabel={
					READER_CONFIG.exitButtonText ||
					__( 'Exit Reader Mode', 'wp-distraction-free-view' )
				}
				headerActions={
					<div className="wpdfv-reader-header-actions">
						{ canReadAloud && (
							<div className="wpdfv-reader-desktop-speech">
								<ReaderButton
									label={ speechButtonLabel }
									onClick={ toggleReadAloud }
									disabled={ isLoading || ! content }
								>
									{ speechButtonLabel }
								</ReaderButton>
								{ 'stopped' !== speechStatus && (
									<ReaderButton
										label={ __(
											'Stop reading',
											'wp-distraction-free-view'
										) }
										onClick={ stopReadAloud }
									>
										{ __(
											'Stop',
											'wp-distraction-free-view'
										) }
									</ReaderButton>
								) }
							</div>
						) }
						{ showReadingTime && (
							<span className="wpdfv-reading-time wpdfv-reading-time--header">
								{ readingTime.label }
							</span>
						) }
						{ showPreferenceControls && (
							<>
								<ReaderButton
									variant="link"
									icon={ settingsIcon }
									label={ __(
										'Reader settings',
										'wp-distraction-free-view'
									) }
									showTooltip={ false }
									className="wpdfv-reader-desktop-settings"
									aria-controls="wpdfv-reader-settings-panel"
									aria-expanded={ isSettingsOpen }
									onClick={ () =>
										setIsSettingsOpen(
											( value ) => ! value
										)
									}
								/>
								<ReaderButton
									variant="link"
									className="wpdfv-reader-mobile-settings"
									aria-controls="wpdfv-reader-settings-panel"
									aria-expanded={ isSettingsOpen }
									onClick={ () =>
										setIsSettingsOpen(
											( value ) => ! value
										)
									}
								>
									{ __(
										'Text settings',
										'wp-distraction-free-view'
									) }
								</ReaderButton>
							</>
						) }
						<div className="wpdfv-reader-desktop-actions">
							<ReaderButton
								variant="link"
								icon={ copyIcon }
								label={ __(
									'Copy Reader Mode link',
									'wp-distraction-free-view'
								) }
								onClick={ copyReaderModeLink }
								disabled={ isLoading || ! readerModeUrl }
							/>
							{ canNativeShare && (
								<ReaderButton
									variant="link"
									icon={ shareIcon }
									label={ __(
										'Share Reader Mode link',
										'wp-distraction-free-view'
									) }
									onClick={ shareReaderModeLink }
									disabled={ isLoading || ! readerModeUrl }
								/>
							) }
							<ReaderButton
								variant="link"
								icon={ printIcon }
								label={ __(
									'Print',
									'wp-distraction-free-view'
								) }
								onClick={ printReader }
								disabled={ isLoading || ! content }
							/>
							<ReaderButton
								variant="link"
								icon={
									isFullscreen
										? exitFullscreenIcon
										: fullscreenIcon
								}
								label={
									isFullscreen
										? __(
												'Exit fullscreen',
												'wp-distraction-free-view'
											)
										: __(
												'Fullscreen',
												'wp-distraction-free-view'
											)
								}
								onClick={ toggleFullscreen }
							/>
						</div>
						<details
							className="wpdfv-reader-mobile-actions"
							ref={ mobileActionsRef }
						>
							<summary>
								{ __( 'More', 'wp-distraction-free-view' ) }
							</summary>
							<div className="wpdfv-reader-mobile-actions__panel">
								{ canReadAloud && (
									<ReaderButton
										onClick={ () =>
											runMobileAction( toggleReadAloud )
										}
										disabled={ isLoading || ! content }
									>
										{ speechButtonLabel }
									</ReaderButton>
								) }
								{ canReadAloud &&
									speechStatus !== 'stopped' && (
										<ReaderButton
											onClick={ () =>
												runMobileAction( stopReadAloud )
											}
										>
											{ __(
												'Stop reading',
												'wp-distraction-free-view'
											) }
										</ReaderButton>
									) }
								<ReaderButton
									onClick={ () =>
										runMobileAction( copyReaderModeLink )
									}
									disabled={ isLoading || ! readerModeUrl }
								>
									{ __(
										'Copy Reader Mode link',
										'wp-distraction-free-view'
									) }
								</ReaderButton>
								{ canNativeShare && (
									<ReaderButton
										onClick={ () =>
											runMobileAction(
												shareReaderModeLink
											)
										}
										disabled={
											isLoading || ! readerModeUrl
										}
									>
										{ __(
											'Share Reader Mode link',
											'wp-distraction-free-view'
										) }
									</ReaderButton>
								) }
								<ReaderButton
									onClick={ () =>
										runMobileAction( printReader )
									}
									disabled={ isLoading || ! content }
								>
									{ __(
										'Print',
										'wp-distraction-free-view'
									) }
								</ReaderButton>
								<ReaderButton
									onClick={ () =>
										runMobileAction( toggleFullscreen )
									}
								>
									{ isFullscreen
										? __(
												'Exit fullscreen',
												'wp-distraction-free-view'
											)
										: __(
												'Fullscreen',
												'wp-distraction-free-view'
											) }
								</ReaderButton>
							</div>
						</details>
					</div>
				}
				title={
					title || __( 'Reader Mode', 'wp-distraction-free-view' )
				}
				onRequestClose={ closeReader }
				shouldCloseOnClickOutside={ false }
			>
				{ isEnabled( 'readingProgressEnabled' ) && (
					<div className="wpdfv-reading-progress" aria-hidden="true">
						<span style={ { width: `${ progress }%` } } />
					</div>
				) }

				{ linkFeedback && (
					<ReaderNotice status={ linkFeedback.status }>
						{ linkFeedback.message }
					</ReaderNotice>
				) }

				{ resumePosition && (
					<ReaderResumePrompt
						progress={ resumePosition.progress }
						onResume={ resumeReading }
						onDismiss={ dismissResume }
					/>
				) }

				{ showPreferenceControls && isSettingsOpen && (
					<aside
						className="wpdfv-reader-settings-panel"
						id="wpdfv-reader-settings-panel"
						aria-label={ __(
							'Reader settings',
							'wp-distraction-free-view'
						) }
					>
						<div className="wpdfv-reader-settings-panel__header">
							<h2>
								{ __(
									'Reader settings',
									'wp-distraction-free-view'
								) }
							</h2>
							<ReaderButton
								variant="link"
								icon={ closeIcon }
								label={ __(
									'Close reader settings',
									'wp-distraction-free-view'
								) }
								showTooltip={ false }
								onClick={ () => setIsSettingsOpen( false ) }
							/>
						</div>
						<PreferenceControls
							preferences={ preferences }
							onChange={ updatePreference }
						/>
						<ContentPreferenceControls
							preferences={ preferences }
							onChange={ ( key, value ) =>
								savePreference( key, Boolean( value ) )
							}
						/>
					</aside>
				) }

				{ showTableOfContents && (
					<ReaderTableOfContents
						items={ tocItems }
						onNavigate={ navigateToHeading }
					/>
				) }

				<div
					className={ readerContentClassName }
					id="wpdfv-print"
					ref={ contentRef }
				>
					{ ! isLoading && content && (
						<header className="wpdfv-reader-print-header">
							<h1>{ title }</h1>
							{ permalink && (
								<p>
									{ sprintf(
										/* translators: %s: Source URL for printed Reader Mode content. */
										__(
											'Source: %s',
											'wp-distraction-free-view'
										),
										permalink
									) }
								</p>
							) }
						</header>
					) }
					{ isLoading && (
						<div className="wpdfv-reader-loading">
							<ReaderSpinner />
						</div>
					) }

					{ error && (
						<ReaderNotice status="error">{ error }</ReaderNotice>
					) }

					{ ! isLoading && content && <RawHTML>{ content }</RawHTML> }
				</div>
			</ReaderDialog>
		)
	);
};

if ( ! window.wpdfvReaderModeInitialized ) {
	window.wpdfvReaderModeInitialized = true;

	const root =
		document.getElementById( 'wpdfv-reader-root' ) ||
		document.createElement( 'div' );

	root.id = 'wpdfv-reader-root';

	if (
		root.parentNode !== document.body ||
		root !== document.body.firstChild
	) {
		document.body.insertBefore( root, document.body.firstChild );
	}

	render( <ReaderApp />, root );
}
