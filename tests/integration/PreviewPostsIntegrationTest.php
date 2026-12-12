<?php
/**
 * First-use preview search integration coverage.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Tests\Integration;

use PHPUnit\Framework\TestCase;
use WPDFV\Includes\Reader;

class PreviewPostsIntegrationTest extends TestCase {
	public function test_preview_search_respects_availability_and_access() {
		$previous_user     = get_current_user_id();
		$previous_settings = get_option( 'wpdfv_settings', null );
		$post_ids          = [];
		$token             = 'wpdfv-preview-' . wp_generate_password( 12, false );
		try {
			$settings                     = Reader::get_default_settings();
			$settings['where_to_display'] = [ 'post' ];
			update_option( 'wpdfv_settings', $settings );
			Reader::invalidate_request_cache();

			foreach ( [ 'eligible', 'disabled', 'override', 'protected', 'private', 'draft' ] as $kind ) {
				$args = [
					'post_title'  => $token . ' ' . $kind,
					'post_type'   => 'override' === $kind ? 'page' : 'post',
					'post_status' => in_array( $kind, [ 'private', 'draft' ], true ) ? $kind : 'publish',
				];
				if ( 'protected' === $kind ) {
					$args['post_password'] = 'protected';
				}
				$post_ids[ $kind ] = wp_insert_post( $args );
			}
			update_post_meta( $post_ids['disabled'], Reader::POST_AVAILABILITY_META, 'disabled' );
			update_post_meta( $post_ids['override'], Reader::POST_AVAILABILITY_META, 'enabled' );

			$request = new \WP_REST_Request( 'GET', '/wp-distraction-free-view/v1/preview-posts' );
			$request->set_param( 'search', $token );
			wp_set_current_user( 0 );
			$this->assertSame( 401, rest_do_request( $request )->get_status() );

			wp_set_current_user( 1 );
			$response = rest_do_request( $request );
			$this->assertSame( 200, $response->get_status() );
			$posts = $response->get_data()['posts'];
			$ids   = array_column( $posts, 'id' );
			sort( $ids );
			$expected = [ $post_ids['eligible'], $post_ids['override'] ];
			sort( $expected );
			$this->assertSame( $expected, $ids );
			foreach ( $posts as $post ) {
				$this->assertStringContainsString( 'reader-mode=1', $post['url'] );
				$this->assertNotEmpty( $post['editUrl'] );
			}
			$this->assertSame( $settings, get_option( 'wpdfv_settings' ) );
			$deny_edit = static function ( $caps, $cap ) {
				return 'edit_post' === $cap ? [ 'do_not_allow' ] : $caps;
			};
			add_filter( 'map_meta_cap', $deny_edit, 10, 2 );
			try {
				$posts = rest_do_request( $request )->get_data()['posts'];
				$this->assertSame( [ null, null ], array_column( $posts, 'editUrl' ) );
			} finally {
				remove_filter( 'map_meta_cap', $deny_edit, 10 );
			}

			$request->set_param( 'search', $token . ' no-such-content' );
			$this->assertSame( [], rest_do_request( $request )->get_data()['posts'] );
			$request->set_param( 'search', $token );

			$settings['where_to_display'] = [];
			update_option( 'wpdfv_settings', $settings );
			Reader::invalidate_request_cache();
			$posts = rest_do_request( $request )->get_data()['posts'];
			$this->assertSame( [ $post_ids['override'] ], array_column( $posts, 'id' ) );
			$this->assertSame( $settings, get_option( 'wpdfv_settings' ) );

			delete_option( 'wpdfv_settings' );
			Reader::invalidate_request_cache();
			$posts = rest_do_request( $request )->get_data()['posts'];
			$ids   = array_column( $posts, 'id' );
			sort( $ids );
			$this->assertSame( $expected, $ids );
		} finally {
			foreach ( $post_ids as $post_id ) {
				wp_delete_post( $post_id, true );
			}
			if ( null === $previous_settings ) {
				delete_option( 'wpdfv_settings' );
			} else {
				update_option( 'wpdfv_settings', $previous_settings );
			}
			Reader::invalidate_request_cache();
			wp_set_current_user( $previous_user );
		}
	}
}
