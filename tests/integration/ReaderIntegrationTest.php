<?php
/**
 * Reader Mode WordPress integration tests.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Tests\Integration;

use PHPUnit\Framework\TestCase;
use WP_REST_Request;
use WP_REST_Server;
use WPDFV\Admin\ContentSettings;
use WPDFV\Admin\Upgrades;
use WPDFV\Includes\Abilities;
use WPDFV\Includes\Actions;
use WPDFV\Includes\DiscoveryMetadata;
use WPDFV\Includes\Reader;
use WPDFV\Includes\Templates;
use WPDFV\Plugin;

/**
 * Covers WordPress contracts that the fast shim tests cannot prove.
 */
class ReaderIntegrationTest extends TestCase {
	/**
	 * REST server instance before the test.
	 *
	 * @var WP_REST_Server|null
	 */
	private $server;

	/**
	 * Post IDs created by the test.
	 *
	 * @var int[]
	 */
	private $post_ids = [];

	/**
	 * Site IDs created by the test.
	 *
	 * @var int[]
	 */
	private $site_ids = [];

	/**
	 * Set up WordPress REST routing for each test.
	 *
	 * @return void
	 */
	protected function setUp(): void {
		parent::setUp();

		$this->server              = isset( $GLOBALS['wp_rest_server'] ) ? $GLOBALS['wp_rest_server'] : null;
		$GLOBALS['wp_rest_server'] = new WP_REST_Server();

		do_action( 'rest_api_init' );
		update_option( 'wpdfv_settings', Reader::get_default_settings(), false );
		wp_set_current_user( 0 );
	}

	/**
	 * Restore REST server state.
	 *
	 * @return void
	 */
	protected function tearDown(): void {
		foreach ( $this->post_ids as $post_id ) {
			wp_delete_post( $post_id, true );
		}

		foreach ( $this->site_ids as $site_id ) {
			wp_delete_site( $site_id );
		}

		delete_option( 'wpdfv_settings' );
		delete_option( 'wpdfv_version' );
		delete_option( 'wpdfv_general' );
		delete_option( 'wpdfv_upgrade_error' );
		$GLOBALS['wp_rest_server'] = $this->server;

		parent::tearDown();
	}

	/**
	 * CPTs registered after our callback is attached expose Reader Mode REST metadata.
	 *
	 * @return void
	 */
	public function test_later_registered_public_post_type_has_reader_rest_metadata() {
		$original_init                = $GLOBALS['wp_filter']['init'];
		$GLOBALS['wp_filter']['init'] = new \WP_Hook();
		$content_settings             = new ContentSettings();
		$post_type                    = 'wpdfv_late_fixture';

		try {
			// Model a plugin loaded later, using the default init priority.
			add_action(
				'init',
				static function () use ( $post_type ) {
					register_post_type(
						$post_type,
						[
							'public'       => true,
							'show_in_rest' => true,
							'supports'     => [ 'title', 'editor', 'custom-fields' ],
						]
					);
				}
			);
			// Exercise real hook ordering without rerunning unrelated init callbacks.
			$GLOBALS['wp_filter']['init']->do_action( [] );
			$controller = new \WP_REST_Posts_Controller( $post_type );
			$schema     = $controller->get_item_schema();
			$properties = $schema['properties']['meta']['properties'];

			$this->assertArrayHasKey( Reader::POST_AVAILABILITY_META, $properties );
			$this->assertArrayHasKey( ContentSettings::TEMPLATE_META, $properties );
			$this->assertSame( 'inherit', $properties[ Reader::POST_AVAILABILITY_META ]['default'] );
			$this->assertSame( '', $properties[ ContentSettings::TEMPLATE_META ]['default'] );
		} finally {
			$GLOBALS['wp_filter']['init'] = $original_init;
			remove_action( 'add_meta_boxes', [ $content_settings, 'add_meta_boxes' ] );
			remove_action( 'save_post', [ $content_settings, 'save_post' ] );
			unregister_post_meta( $post_type, Reader::POST_AVAILABILITY_META );
			unregister_post_meta( $post_type, ContentSettings::TEMPLATE_META );
			unregister_post_type( $post_type );
		}
	}

	/**
	 * Missing posts return the public REST not-found contract.
	 *
	 * @return void
	 */
	public function test_rest_content_returns_404_for_missing_post() {
		$response = $this->dispatch_content_request( 999999 );

		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'wpdfv_post_not_found', $response->as_error()->get_error_code() );
	}

	/**
	 * Password-protected posts are not exposed through Reader Mode.
	 *
	 * @return void
	 */
	public function test_rest_content_returns_403_for_password_protected_post() {
		$post_id = $this->create_post(
			[
				'post_status'   => 'publish',
				'post_password' => 'secret',
			]
		);

		$response = $this->dispatch_content_request( $post_id );

		$this->assertSame( 403, $response->get_status() );
		$this->assertSame( 'wpdfv_post_forbidden', $response->as_error()->get_error_code() );
	}

	/**
	 * Private posts are forbidden to anonymous readers.
	 *
	 * @return void
	 */
	public function test_rest_content_returns_403_for_private_post() {
		$post_id = $this->create_post(
			[
				'post_status' => 'private',
			]
		);

		$response = $this->dispatch_content_request( $post_id );

		$this->assertSame( 403, $response->get_status() );
		$this->assertSame( 'wpdfv_post_forbidden', $response->as_error()->get_error_code() );
	}

	/**
	 * Disabled post types are not available through Reader Mode.
	 *
	 * @return void
	 */
	public function test_rest_content_returns_403_for_disabled_post_type() {
		update_option(
			'wpdfv_settings',
			array_merge(
				Reader::get_default_settings(),
				[
					'where_to_display' => [ 'page' ],
				]
			),
			false
		);

		$post_id = $this->create_post(
			[
				'post_status' => 'publish',
				'post_type'   => 'post',
			]
		);

		$response = $this->dispatch_content_request( $post_id );

		$this->assertSame( 403, $response->get_status() );
		$this->assertSame( 'wpdfv_post_forbidden', $response->as_error()->get_error_code() );
	}

	/**
	 * Public posts return rendered Reader Mode content.
	 *
	 * @return void
	 */
	public function test_rest_content_returns_200_for_public_post() {
		$post_id = $this->create_post(
			[
				'post_content' => '<p>Readable integration content.</p>',
				'post_status'  => 'publish',
				'post_title'   => 'Reader contract',
			]
		);

		$response = $this->dispatch_content_request( $post_id );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( $post_id, $data['id'] );
		$this->assertStringContainsString( 'Readable integration content.', $data['content'] );
		$this->assertArrayHasKey( 'readingTime', $data );
	}

	/** Automatic placement and its app must agree on archives and supported single posts. */
	public function test_automatic_content_button_and_assets_share_page_context() {
		update_option(
			'wpdfv_settings',
			array_merge(
				Reader::get_default_settings(),
				[
					'automatic_button_enabled' => true,
					'display_location'         => 'before_content',
				]
			)
		);
		global $post, $wp_query;
		$previous_query = $wp_query;
		$previous_post  = $post ?? null;
		$post           = get_post( $this->create_post() );
		$wp_query       = new \WP_Query();
		wp_dequeue_script( 'wpdfv-core' );
		try {
			$wp_query->is_archive = true;
			do_action( 'wp_enqueue_scripts' );
			$this->assertFalse( wp_script_is( 'wpdfv-core', 'enqueued' ) );
			$this->assertStringNotContainsString( 'wpdfv-reader-toggle', apply_filters( 'the_content', $post->post_content ) );

			$wp_query->is_archive        = false;
			$wp_query->is_singular       = true;
			$wp_query->queried_object    = $post;
			$wp_query->queried_object_id = $post->ID;
			do_action( 'wp_enqueue_scripts' );
			$this->assertTrue( wp_script_is( 'wpdfv-core', 'enqueued' ) );
			$this->assertStringContainsString( 'wpdfv-reader-toggle', apply_filters( 'the_content', $post->post_content ) );
		} finally {
			$wp_query = $previous_query;
			$post     = $previous_post;
			wp_dequeue_script( 'wpdfv-core' );
			wp_dequeue_style( 'wpdfv-core' );
		}
	}

	/** Text extraction preserves inline words, block boundaries and literal markup in code. */
	public function test_structured_text_preserves_visible_words_and_code() {
		$post_id  = $this->create_post( [ 'post_content' => '<p>Ready</p><p>Next<br>line</p><p>co<em>de</em></p><pre><code>&lt;div&gt;literal&lt;/div&gt;</code></pre>' ] );
		$response = $this->dispatch_structured_content_request( $post_id );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertStringContainsString( 'Ready Next line code <div>literal</div>', $data['text'] );
		$this->assertStringContainsString( '&lt;div&gt;literal&lt;/div&gt;', $data['html'] );
	}

	/** Both Reader Mode endpoints count visible paragraphs and escaped code alike. */
	public function test_interactive_and_structured_reading_times_match() {
		foreach ( [ str_repeat( '<p>word</p>', 210 ), '<p>' . str_repeat( '&lt;sample&gt; ', 210 ) . '</p>' ] as $content ) {
			$post_id     = $this->create_post( [ 'post_content' => $content ] );
			$interactive = $this->dispatch_content_request( $post_id );
			$structured  = $this->dispatch_structured_content_request( $post_id );
			$this->assertSame( 200, $interactive->get_status() );
			$this->assertSame( 200, $structured->get_status() );
			$this->assertSame( 2, $interactive->get_data()['readingTime']['minutes'] );
			$this->assertSame( $interactive->get_data()['readingTime'], $structured->get_data()['readingTime'] );
		}
	}

	/**
	 * Structured content exposes only public, sanitized Reader Mode data.
	 *
	 * @return void
	 */
	public function test_structured_rest_content_returns_public_metadata_and_sanitized_content() {
		$post_id = $this->create_post(
			[
				'post_content' => '<p>Structured <strong>reader</strong> content.</p>',
				'post_status'  => 'publish',
				'post_title'   => 'Structured reader title',
				'post_excerpt' => 'A useful excerpt.',
			]
		);
		global $wpdb;
		$wpdb->update(
			$wpdb->posts,
			[ 'post_content' => '<p>Structured <strong>reader</strong> content.</p><script>privateScript()</script>' ],
			[ 'ID' => $post_id ]
		);
		clean_post_cache( $post_id );

		$response = $this->dispatch_structured_content_request( $post_id );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( get_permalink( $post_id ), $data['canonicalUrl'] );
		$this->assertSame( 'Structured reader title', $data['title'] );
		$this->assertSame( 'A useful excerpt.', $data['excerpt'] );
		$this->assertStringContainsString( 'Structured reader content.', $data['text'] );
		$this->assertStringNotContainsString( 'privateScript', $data['text'] );
		$this->assertStringNotContainsString( '<script', $data['html'] );
		$this->assertNotEmpty( $data['language'] );
		$this->assertNotEmpty( $data['publishedAt'] );
		$this->assertNotEmpty( $data['modifiedAt'] );
		$this->assertSame( 'post', $data['postType'] );
		$this->assertArrayHasKey( 'readingTime', $data );
		$this->assertNull( $data['featuredImage'] );
		$this->assertArrayNotHasKey( 'scripts', $data );
		$this->assertArrayNotHasKey( 'email', $data );
	}

	/**
	 * Structured content uses the same privacy gate as the Reader Mode route.
	 *
	 * @return void
	 */
	public function test_structured_rest_content_forbids_private_posts_for_anonymous_readers() {
		$post_id = $this->create_post( [ 'post_status' => 'private' ] );

		$response = $this->dispatch_structured_content_request( $post_id );

		$this->assertSame( 403, $response->get_status() );
		$this->assertSame( 'wpdfv_post_forbidden', $response->as_error()->get_error_code() );
	}

	/** Discovery metadata respects public-read gates and tolerates optional fields removed by filters. */
	public function test_discovery_metadata_gates_private_content_and_omits_missing_optional_fields() {
		update_option( 'wpdfv_settings', array_merge( Reader::get_default_settings(), [ 'discovery_metadata_enabled' => true ] ), false );
		$metadata = new DiscoveryMetadata();
		$private  = $this->create_post( [ 'post_status' => 'private' ] );
		$password = $this->create_post(
			[
				'post_status'   => 'publish',
				'post_password' => 'secret',
			]
		);
		$disabled = $this->create_post( [ 'post_status' => 'publish' ] );
		update_post_meta( $disabled, Reader::POST_AVAILABILITY_META, 'disabled' );

		global $wp_query, $post;
		$wp_query->is_single   = true;
		$wp_query->is_singular = true;
		foreach ( [ $private, $password, $disabled ] as $post_id ) {
			$post                     = get_post( $post_id );
			$wp_query->queried_object = $post;
			ob_start();
			$metadata->render();
			$output = ob_get_clean();
			$this->assertSame( '', $output );
		}

		$public                   = $this->create_post(
			[
				'post_status'  => 'publish',
				'post_title'   => 'Public discovery',
				'post_content' => '[wpdfv_discovery_probe]',
			]
		);
		$post                     = get_post( $public );
		$wp_query->queried_object = $post;
		$disable_metadata         = static function () {
			return false;
		};
		add_filter( 'wpdfv_discovery_metadata_enabled', $disable_metadata );
		ob_start();
		$metadata->render();
		$this->assertSame( '', ob_get_clean() );
		remove_filter( 'wpdfv_discovery_metadata_enabled', $disable_metadata );
		$remove_optional   = static function ( $data ) {
			unset( $data['author'], $data['featuredImage'], $data['excerpt'] );
			return $data;
		};
		$filtered_metadata = null;
		$structured_data   = null;
		$adjust_metadata   = static function ( $metadata, $data ) use ( &$filtered_metadata, &$structured_data ) {
			$filtered_metadata = $metadata;
			$structured_data   = $data;
			return false;
		};
		$calls             = 0;
		add_shortcode(
			'wpdfv_discovery_probe',
			static function () use ( &$calls ) {
				++$calls;
				return 'Shortcode result';
			}
		);
		add_filter( 'wpdfv_structured_reader_content', $remove_optional );
		add_filter( 'wpdfv_discovery_metadata', $adjust_metadata, 10, 2 );
		try {
			ob_start();
			$metadata->render();
			$this->assertSame( '', ob_get_clean() );
			$this->assertArrayNotHasKey( 'author', $filtered_metadata );
			$this->assertArrayNotHasKey( 'image', $filtered_metadata );
			$this->assertArrayNotHasKey( 'description', $filtered_metadata );
			$this->assertStringContainsString( 'Shortcode result', $structured_data['text'] );
			$this->assertArrayHasKey( 'html', $structured_data );
			$this->assertSame( 1, $calls );

			remove_filter( 'wpdfv_structured_reader_content', $remove_optional );
			remove_filter( 'wpdfv_discovery_metadata', $adjust_metadata );
			ob_start();
			$metadata->render();
			$output = ob_get_clean();
			$this->assertStringContainsString( 'application/ld+json', $output );
			$this->assertStringNotContainsString( '"description"', $output );
			$this->assertSame( 1, $calls, 'Default discovery should leave the article for the theme to render.' );
			apply_filters( 'the_content', $post->post_content );
			$this->assertSame( 2, $calls );
		} finally {
			remove_filter( 'wpdfv_structured_reader_content', $remove_optional );
			remove_filter( 'wpdfv_discovery_metadata', $adjust_metadata );
			remove_shortcode( 'wpdfv_discovery_probe' );
		}
	}

	/**
	 * Per-post availability overrides can enable or disable a public post.
	 *
	 * @return void
	 */
	public function test_reader_content_respects_per_post_availability_override() {
		update_option(
			'wpdfv_settings',
			array_merge( Reader::get_default_settings(), [ 'where_to_display' => [ 'page' ] ] ),
			false
		);
		$post_id = $this->create_post( [ 'post_status' => 'publish' ] );

		$this->assertSame( 403, $this->dispatch_content_request( $post_id )->get_status() );

		update_post_meta( $post_id, Reader::POST_AVAILABILITY_META, 'enabled' );
		$this->assertSame( 200, $this->dispatch_content_request( $post_id )->get_status() );

		update_option(
			'wpdfv_settings',
			array_merge( Reader::get_default_settings(), [ 'where_to_display' => [ 'post' ] ] ),
			false
		);
		update_post_meta( $post_id, Reader::POST_AVAILABILITY_META, 'disabled' );
		$this->assertSame( 403, $this->dispatch_content_request( $post_id )->get_status() );
	}

	/**
	 * A valid per-post template override is used when rendering Reader content.
	 *
	 * @return void
	 */
	public function test_reader_content_uses_per_post_template_override() {
		$template_filter = static function ( $templates ) {
			$templates['compact'] = [
				'label'   => 'Compact',
				'content' => '<!-- wp:paragraph --><p>Compact Reader template.</p><!-- /wp:paragraph -->',
			];

			return $templates;
		};
		add_filter( 'wpdfv_modal_templates', $template_filter );
		Templates::invalidate_request_cache();
		$post_id = $this->create_post( [ 'post_status' => 'publish' ] );
		update_post_meta( $post_id, '_wpdfv_reader_template', 'compact' );

		try {
			$response = $this->dispatch_content_request( $post_id );
		} finally {
			remove_filter( 'wpdfv_modal_templates', $template_filter );
			Templates::invalidate_request_cache();
		}

		$this->assertSame( 200, $response->get_status() );
		$this->assertStringContainsString( 'Compact Reader template.', $response->get_data()['content'] );
	}

	/**
	 * Per-content overrides are registered for public post types in the REST meta schema.
	 *
	 * @return void
	 */
	public function test_content_override_meta_is_registered_for_public_post_types() {
		$post_meta = get_registered_meta_keys( 'post', 'post' );
		$this->assertArrayHasKey( Reader::POST_AVAILABILITY_META, $post_meta );
		$this->assertArrayHasKey( '_wpdfv_reader_template', $post_meta );
	}

	/**
	 * The Abilities API exposes only publicly available Reader Mode content.
	 *
	 * @return void
	 */
	public function test_abilities_api_is_optional_and_rejects_private_content() {
		if ( ! function_exists( 'wp_register_ability' ) || ! function_exists( 'wp_get_ability' ) ) {
			$this->markTestSkipped( 'The WordPress Abilities API requires WordPress 6.9 or later.' );
		}

		$service = new Abilities();
		do_action( 'wp_abilities_api_categories_init' );
		do_action( 'wp_abilities_api_init' );

		$this->assertNotNull( wp_get_ability( Abilities::ABILITY ) );
		$canonical = wp_get_ability( Abilities::CANONICAL_ABILITY );
		$this->assertNotNull( $canonical );
		$this->assertSame( [ 'post_id' ], $canonical->get_input_schema()['required'] );

		$public_post_id  = $this->create_post( [ 'post_status' => 'publish' ] );
		$private_post_id = $this->create_post( [ 'post_status' => 'private' ] );

		$this->assertTrue( $service->can_read_content( [ 'post_id' => $public_post_id ] ) );
		$this->assertSame( $public_post_id, $canonical->execute( [ 'post_id' => $public_post_id ] )['id'] );
		$this->assertFalse( $service->can_read_content( [ 'post_id' => $private_post_id ] ) );
		$this->assertInstanceOf( \WP_Error::class, $service->get_reader_content( [ 'post_id' => $private_post_id ] ) );
	}

	/**
	 * Real WordPress KSES keeps trusted provider embeds interactive in REST output.
	 *
	 * @return void
	 */
	public function test_rest_content_preserves_provider_iframes_after_kses() {
		$source_content = '<p>Embedded content.</p><figure class="wp-block-embed is-provider-youtube"><div class="wp-block-embed__wrapper"><iframe src="https://www.youtube.com/embed/video-123"></iframe></div></figure><figure class="wp-block-embed is-provider-spotify"><div class="wp-block-embed__wrapper"><iframe src="https://open.spotify.com/embed/playlist/playlist-123"></iframe></div></figure>';
		$previous_user  = get_current_user_id();

		wp_set_current_user( 1 );

		try {
			$post_id = $this->create_post(
				[
					'post_content' => $source_content,
					'post_status'  => 'publish',
				]
			);
		} finally {
			wp_set_current_user( $previous_user );
		}

		$response = $this->dispatch_content_request( $post_id );
		$data     = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 2, substr_count( $data['content'], '<iframe ' ) );
		$this->assertStringContainsString( 'src="https://www.youtube.com/embed/video-123"', $data['content'] );
		$this->assertStringContainsString( 'src="https://open.spotify.com/embed/playlist/playlist-123"', $data['content'] );
		$this->assertSame( [], $data['scripts'] );
		$this->assertSame( $source_content, get_post( $post_id )->post_content );
	}

	/**
	 * TOC generation cannot turn attribute-like title text into executable markup.
	 *
	 * @return void
	 */
	public function test_prepare_rendered_content_keeps_attribute_text_inside_heading_title() {
		$title    = 'Comparison > id=foo onmouseover=alert(1)//';
		$prepared = Reader::prepare_rendered_content( '<h2 title="' . $title . '">Heading</h2>' );
		$document = new \DOMDocument();

		$document->loadHTML( $prepared['content'], LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD );
		$heading = $document->getElementsByTagName( 'h2' )->item( 0 );

		$this->assertInstanceOf( \DOMElement::class, $heading );
		$this->assertSame( $title, $heading->getAttribute( 'title' ) );
		$this->assertSame( 'heading', $heading->getAttribute( 'id' ) );
		$this->assertFalse( $heading->hasAttribute( 'onmouseover' ) );
		$this->assertSame( 'heading', $prepared['toc'][0]['id'] );
	}

	/**
	 * Registered non-YouTube/Spotify providers use the core oEmbed registry.
	 *
	 * @return void
	 */
	public function test_rest_content_preserves_registered_oembed_provider_fallback() {
		$source_content = '<p>https://vimeo.com/22439234</p>';
		$previous_user  = get_current_user_id();
		$oembed_filter  = static function ( $result, $url ) {
			if ( 'https://vimeo.com/22439234' !== $url ) {
				return $result;
			}

			return '<iframe src="https://player.vimeo.com/video/22439234"></iframe>';
		};

		add_filter( 'pre_oembed_result', $oembed_filter, 10, 2 );

		wp_set_current_user( 1 );

		try {
			$post_id = $this->create_post(
				[
					'post_content' => $source_content,
					'post_status'  => 'publish',
				]
			);

			$response = $this->dispatch_content_request( $post_id );
		} finally {
			remove_filter( 'pre_oembed_result', $oembed_filter, 10 );
			wp_set_current_user( $previous_user );
		}

		$data = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertStringContainsString( 'Open Vimeo content', $data['content'] );
		$this->assertStringNotContainsString( '<iframe', $data['content'] );
		$this->assertSame( $source_content, get_post( $post_id )->post_content );
	}

	/**
	 * Registered non-interactive providers with script-based oEmbed output use the fallback.
	 *
	 * @return void
	 */
	public function test_rest_content_rejects_registered_oembed_provider_scripts() {
		$source_content = '<p>https://vimeo.com/22439234</p>';
		$previous_user  = get_current_user_id();
		$oembed_filter  = static function ( $result, $url ) {
			if ( 'https://vimeo.com/22439234' !== $url ) {
				return $result;
			}

			return '<blockquote class="vimeo-embed">Vimeo content</blockquote><script async src="https://player.vimeo.com/api/player.js"></script>';
		};

		add_filter( 'pre_oembed_result', $oembed_filter, 10, 2 );

		wp_set_current_user( 1 );

		try {
			$post_id = $this->create_post(
				[
					'post_content' => $source_content,
					'post_status'  => 'publish',
				]
			);

			$response = $this->dispatch_content_request( $post_id );
		} finally {
			remove_filter( 'pre_oembed_result', $oembed_filter, 10 );
			wp_set_current_user( $previous_user );
		}

		$data = $response->get_data();

		$this->assertSame( 200, $response->get_status() );
		$this->assertStringContainsString( 'Open Vimeo content', $data['content'] );
		$this->assertStringNotContainsString( 'vimeo-embed', $data['content'] );
		$this->assertStringNotContainsString( '<script', $data['content'] );
		$this->assertSame( [], $data['scripts'] );
		$this->assertSame( $source_content, get_post( $post_id )->post_content );
	}

	/**
	 * Provider aliases and protocol-relative URLs use the registered provider list.
	 *
	 * @return void
	 */
	public function test_registered_provider_aliases_use_safe_fallbacks() {
		$result = Reader::filter_supported_embed_html(
			'<iframe src="//flic.kr/p/abc123"></iframe>',
			'//flic.kr/p/abc123'
		);

		$this->assertStringContainsString( 'Open Flickr content', $result );
		$this->assertStringContainsString( 'href="//flic.kr/p/abc123"', $result );
		$this->assertStringNotContainsString( '<iframe', $result );
	}

	/**
	 * The reader button block registers from block.json and renders from post context.
	 *
	 * @return void
	 */
	public function test_reader_button_block_registers_and_renders() {
		$registry = \WP_Block_Type_Registry::get_instance();
		$block    = $registry->get_registered( 'wpdfv/reader-button' );

		$this->assertNotFalse( $block );
		$this->assertSame( 'Reader Mode Toggle', $block->title );
		$this->assertContains( 'postId', $block->uses_context );

		$post_id = $this->create_post(
			[
				'post_status' => 'publish',
				'post_title'  => 'ReaderToggleQueryFixture',
			]
		);

		$markup = do_blocks(
			'<!-- wp:query {"queryId":1,"query":{"perPage":1,"postType":"post","search":"ReaderToggleQueryFixture"}} --><!-- wp:post-template --><!-- wp:wpdfv/reader-button {"buttonText":"Open Reader"} /--><!-- /wp:post-template --><!-- /wp:query -->'
		);

		$this->assertStringContainsString( 'wpdfv-reader-toggle', $markup );
		$this->assertStringContainsString( 'data-post-id="' . $post_id . '"', $markup );
		$this->assertStringContainsString( 'Open Reader', $markup );
	}

	/**
	 * Activation initializes fresh installs using real WordPress options.
	 *
	 * @return void
	 */
	public function test_activation_initializes_default_options() {
		delete_option( 'wpdfv_settings' );
		delete_option( 'wpdfv_version' );
		delete_option( 'wpdfv_general' );

		( new Plugin() )->activate();

		$this->assertSame( WPDFV_VERSION, get_option( 'wpdfv_version' ) );
		$defaults = Reader::get_default_settings();
		$this->assertSame( $defaults, Reader::get_settings() );
		unset( $defaults['button_text'], $defaults['exit_button_text'] );
		$this->assertSame( $defaults, get_option( 'wpdfv_settings' ) );
	}

	/**
	 * Legacy settings migrate through WordPress option APIs.
	 *
	 * @return void
	 */
	public function test_upgrade_migrates_legacy_options() {
		update_option( 'wpdfv_version', '1.5.0', false );
		update_option(
			'wpdfv_general',
			[
				'display_read_mode_at' => 'before_content',
				'read_mode_btn_text'   => 'Legacy button',
			],
			false
		);

		( new Upgrades() )->process_automatic_upgrades();

		$settings = get_option( 'wpdfv_settings' );

		$this->assertSame( WPDFV_VERSION, get_option( 'wpdfv_version' ) );
		$this->assertSame( 'before_content', $settings['display_location'] );
		$this->assertSame( 'Legacy button', $settings['button_text'] );
	}

	/**
	 * Network activation initializes each site when the suite runs in multisite mode.
	 *
	 * @group ms-required
	 *
	 * @return void
	 */
	public function test_network_activation_initializes_each_site() {
		if ( ! is_multisite() ) {
			$this->markTestSkipped( 'Run integration tests with WP_MULTISITE=1 to cover network activation.' );
		}

		$site_id = $this->create_site();
		delete_option( 'wpdfv_settings' );
		delete_option( 'wpdfv_version' );

		switch_to_blog( $site_id );
		delete_option( 'wpdfv_settings' );
		delete_option( 'wpdfv_version' );
		restore_current_blog();

		( new Plugin() )->activate( true );

		$this->assertSame( WPDFV_VERSION, get_option( 'wpdfv_version' ) );

		switch_to_blog( $site_id );
		$this->assertSame( WPDFV_VERSION, get_option( 'wpdfv_version' ) );
		$defaults = Reader::get_default_settings();
		$this->assertSame( $defaults, Reader::get_settings() );
		unset( $defaults['button_text'], $defaults['exit_button_text'] );
		$this->assertSame( $defaults, get_option( 'wpdfv_settings' ) );
		restore_current_blog();
	}

	/** Verify site-local browser state on a shared origin. */
	public function test_browser_storage_keys_are_scoped_to_the_site_on_multisite() {
		if ( ! is_multisite() ) {
			$this->markTestSkipped( 'Multisite is required.' );
		}

		$site_ids = [ $this->create_site(), $this->create_site() ];
		$method   = new \ReflectionMethod( Actions::class, 'get_frontend_settings' );
		$settings = [];

		foreach ( $site_ids as $site_id ) {
			switch_to_blog( $site_id );
			try {
				$settings[] = $method->invoke( null );
			} finally {
				restore_current_blog();
			}
		}

		$this->assertNotSame( $settings[0]['preferencesStorageKey'], $settings[1]['preferencesStorageKey'] );
		$this->assertNotSame( $settings[0]['positionsStorageKey'], $settings[1]['positionsStorageKey'] );
	}

	/**
	 * Dispatch a Reader Mode content REST request.
	 *
	 * @param int $post_id Post ID.
	 *
	 * @return \WP_REST_Response
	 */
	private function dispatch_content_request( $post_id ) {
		$request = new WP_REST_Request( 'GET', '/wp-distraction-free-view/v1/content/' . absint( $post_id ) );

		return rest_get_server()->dispatch( $request );
	}

	/**
	 * Dispatch a structured Reader Mode REST request.
	 *
	 * @param int $post_id Post ID.
	 *
	 * @return \WP_REST_Response
	 */
	private function dispatch_structured_content_request( $post_id ) {
		$request = new WP_REST_Request( 'GET', '/wp-distraction-free-view/v1/structured-content/' . absint( $post_id ) );

		return rest_get_server()->dispatch( $request );
	}

	/**
	 * Create a WordPress post and track it for cleanup.
	 *
	 * @param array $args Post arguments.
	 *
	 * @return int
	 */
	private function create_post( array $args = [] ) {
		$post_id = wp_insert_post(
			array_merge(
				[
					'post_author'  => 1,
					'post_content' => 'Reader content.',
					'post_status'  => 'publish',
					'post_title'   => 'Reader test post',
					'post_type'    => 'post',
				],
				$args
			),
			true
		);

		$this->assertNotWPError( $post_id );
		$this->post_ids[] = $post_id;

		return $post_id;
	}

	/**
	 * Create a multisite blog and track it for cleanup.
	 *
	 * @return int
	 */
	private function create_site() {
		$site_id = wp_insert_site(
			[
				'domain' => 'site' . wp_rand( 1000, 9999 ) . '.example.org',
				'path'   => '/',
			]
		);

		$this->assertNotWPError( $site_id );
		$this->site_ids[] = $site_id;

		return $site_id;
	}

	/**
	 * Assert a value is not a WP_Error instance.
	 *
	 * @param mixed $actual Value to inspect.
	 *
	 * @return void
	 */
	private function assertNotWPError( $actual ) {
		$this->assertFalse(
			is_wp_error( $actual ),
			is_wp_error( $actual ) ? $actual->get_error_message() : 'Value is not a WP_Error.'
		);
	}
}
