<?php
/**
 * Database lock regression for concurrent settings saves.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Tests\Integration;

use PHPUnit\Framework\TestCase;
use WPDFV\Admin\SettingsApi;
use WPDFV\Admin\Upgrades;
use WPDFV\Includes\Reader;

class SettingsLockIntegrationTest extends TestCase {
	public function test_legacy_migration_rejects_overlapping_rest_save() {
		\update_option( 'wpdfv_settings', [ 'display_location' => 'disable' ], false );
		\update_option( 'wpdfv_version', '1.6.0', false );
		$api     = new SettingsApi();
		$request = new \WP_REST_Request( 'POST' );
		$request->set_body_params( [ 'button_text' => 'After migration' ] );
		$overlap  = null;
		$callback = function ( $value ) use ( $api, $request, &$overlap ) {
			$overlap = $api->update_settings_response( $request );
			return $value;
		};
		\add_filter( 'pre_update_option_wpdfv_settings', $callback );
		try {
			( new Upgrades() )->process_automatic_upgrades();
		} finally {
			\remove_filter( 'pre_update_option_wpdfv_settings', $callback );
		}
		$this->assertInstanceOf( \WP_Error::class, $overlap );
		$this->assertSame( 'wpdfv_settings_busy', $overlap->get_error_code() );
		$this->assertSame( WPDFV_VERSION, \get_option( 'wpdfv_version' ) );
		$this->assertInstanceOf( \WP_REST_Response::class, $api->update_settings_response( $request ) );
		$this->assertSame( 'After migration', \get_option( 'wpdfv_settings' )['button_text'] );
		\delete_option( 'wpdfv_settings' );
		\delete_option( 'wpdfv_version' );
	}

	public function test_stale_legacy_preflight_refreshes_version_before_migration() {
		global $wpdb;
		\delete_option( 'wpdfv_version' );
		\update_option( 'wpdfv_version', '1.6.0', false );
		\update_option( 'wpdfv_settings', [ 'display_location' => 'disable' ], false );
		\get_option( 'wpdfv_version' );
		$wpdb->update( $wpdb->options, [ 'option_value' => WPDFV_VERSION ], [ 'option_name' => 'wpdfv_version' ] );
		$this->assertSame( '1.6.0', \get_option( 'wpdfv_version' ) );
		( new Upgrades() )->process_automatic_upgrades();
		$this->assertSame( WPDFV_VERSION, \get_option( 'wpdfv_version' ) );
		$this->assertSame( 'disable', \get_option( 'wpdfv_settings' )['display_location'] );
		\delete_option( 'wpdfv_settings' );
		\delete_option( 'wpdfv_version' );
	}

	public function test_save_refreshes_a_previously_cached_settings_option() {
		global $wpdb;
		\delete_option( 'wpdfv_settings' );
		$stale = Reader::get_default_settings();
		\update_option( 'wpdfv_settings', $stale, false );
		\get_option( 'wpdfv_settings' );
		$current                         = $stale;
		$current['default_reader_theme'] = 'dark';
		$wpdb->update( $wpdb->options, [ 'option_value' => \maybe_serialize( $current ) ], [ 'option_name' => 'wpdfv_settings' ] );
		$this->assertSame( 'light', \get_option( 'wpdfv_settings' )['default_reader_theme'] );
		$request = new \WP_REST_Request( 'POST' );
		$request->set_body_params( [ 'button_text' => 'Current' ] );
		$this->assertInstanceOf( \WP_REST_Response::class, ( new SettingsApi() )->update_settings_response( $request ) );
		$this->assertSame( 'dark', \get_option( 'wpdfv_settings' )['default_reader_theme'] );
		$this->assertSame( 'Current', \get_option( 'wpdfv_settings' )['button_text'] );
		\delete_option( 'wpdfv_settings' );
	}

	public function test_overlapping_saves_cannot_clobber_each_other() {
		\update_option( 'wpdfv_settings', Reader::get_default_settings(), false );
		$api   = new SettingsApi();
		$first = new \WP_REST_Request( 'POST' );
		$first->set_body_params( [ 'default_reader_theme' => 'dark' ] );
		$second = new \WP_REST_Request( 'POST' );
		$second->set_body_params( [ 'button_text' => 'Second' ] );
		$overlap  = null;
		$callback = function ( $value ) use ( $api, $second, &$overlap ) {
			$overlap = $api->update_settings_response( $second );
			return $value;
		};
		\add_filter( 'pre_update_option_wpdfv_settings', $callback );
		try {
			$api->update_settings_response( $first );
		} finally {
			\remove_filter( 'pre_update_option_wpdfv_settings', $callback );
		}
		$this->assertInstanceOf( \WP_Error::class, $overlap );
		$this->assertSame( 'wpdfv_settings_busy', $overlap->get_error_code() );
		$this->assertInstanceOf( \WP_REST_Response::class, $api->update_settings_response( $second ) );
		$this->assertSame( 'dark', \get_option( 'wpdfv_settings' )['default_reader_theme'] );
		$this->assertSame( 'Second', \get_option( 'wpdfv_settings' )['button_text'] );
		\delete_option( 'wpdfv_settings' );
	}
}
