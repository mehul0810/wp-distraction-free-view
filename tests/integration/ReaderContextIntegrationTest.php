<?php
/**
 * Reader Mode integration regressions for nested post contexts.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Tests\Integration;

use PHPUnit\Framework\TestCase;
use WPDFV\Includes\Filters;
use WPDFV\Includes\Reader;
use WPDFV\Includes\Templates;

class ReaderContextIntegrationTest extends TestCase {
	private $post_ids = [];

	protected function tearDown(): void {
		foreach ( $this->post_ids as $post_id ) {
			wp_delete_post( $post_id, true );
		}
		delete_option( 'wpdfv_settings' );
		parent::tearDown();
	}

	private function make_post( $title ) {
		$post_id = wp_insert_post(
			[
				'post_title'   => $title,
				'post_status'  => 'publish',
				'post_content' => '<!-- wp:paragraph --><p>' . $title . '</p><!-- /wp:paragraph -->',
			],
			true
		);
		$this->assertIsInt( $post_id );
		$this->post_ids[] = $post_id;
		return get_post( $post_id );
	}

	public function test_reader_restores_nested_post_globals_after_render_and_exception() {
		global $wp_query;
		$previous_query = $wp_query;
		$names          = [ 'post', 'id', 'authordata', 'currentday', 'currentmonth', 'page', 'pages', 'multipage', 'more', 'numpages' ];
		$original       = [];
		foreach ( $names as $name ) {
			if ( array_key_exists( $name, $GLOBALS ) ) {
				$original[ $name ] = $GLOBALS[ $name ];
			}
		}

		$main            = $this->make_post( 'Main post' );
		$secondary       = $this->make_post( 'Secondary post' );
		$target          = $this->make_post( 'Reader target' );
		$wp_query        = new \WP_Query();
		$wp_query->post  = $main;
		$GLOBALS['post'] = $secondary;
		setup_postdata( $secondary );
		$before = [];
		foreach ( $names as $name ) {
			if ( array_key_exists( $name, $GLOBALS ) ) {
				$before[ $name ] = $GLOBALS[ $name ];
			}
		}

		$fail_render = static function () {
			throw new \RuntimeException( 'Simulated render failure' );
		};

		try {
			Templates::render_modal_content( $target );
			foreach ( $before as $name => $value ) {
				$this->assertSame( $value, $GLOBALS[ $name ] );
			}

			add_filter( 'render_block', $fail_render );
			try {
				Templates::render_modal_content( $target );
				$this->fail( 'The test filter must interrupt rendering.' );
			} catch ( \RuntimeException $error ) {
				$this->assertSame( 'Simulated render failure', $error->getMessage() );
			}
			foreach ( $before as $name => $value ) {
				$this->assertSame( $value, $GLOBALS[ $name ] );
			}
		} finally {
			remove_filter( 'render_block', $fail_render );
			$wp_query = $previous_query;
			foreach ( $names as $name ) {
				if ( array_key_exists( $name, $original ) ) {
					$GLOBALS[ $name ] = $original[ $name ];
				} else {
					unset( $GLOBALS[ $name ] );
				}
			}
		}
	}

	public function test_automatic_button_does_not_enter_a_related_post_loop() {
		global $wp_query, $post;
		$previous_query              = $wp_query;
		$previous_post               = $post ?? null;
		$main                        = $this->make_post( 'Main post' );
		$related                     = $this->make_post( 'Related post' );
		$wp_query                    = new \WP_Query();
		$wp_query->is_singular       = true;
		$wp_query->queried_object    = $main;
		$wp_query->queried_object_id = $main->ID;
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
		Reader::invalidate_request_cache();
		$filters = new Filters();
		try {
			$post = $main;
			$this->assertStringContainsString( 'wpdfv-reader-toggle', $filters->filter_content( 'Main' ) );
			$post = $related;
			$this->assertSame( 'Related', $filters->filter_content( 'Related' ) );
		} finally {
			remove_filter( 'the_content', [ $filters, 'filter_content' ] );
			remove_filter( 'body_class', [ $filters, 'add_body_classes' ] );
			$wp_query = $previous_query;
			$post     = $previous_post;
		}
	}
}
