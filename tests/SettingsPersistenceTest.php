<?php
/**
 * Regression tests for settings persistence and migration.
 *
 * @package WPDistractionFreeView
 */

namespace WPDFV\Tests;

use PHPUnit\Framework\TestCase;
use WPDFV\Tests\TestableUpgrades as Upgrades;
use WPDFV\Includes\Reader;
use WPDFV\Plugin;

class SettingsPersistenceTest extends TestCase {
	protected function setUp(): void {
		\wpdfv_tests_reset_state();
	}

	private function request( array $data ) {
		$request = new \WP_REST_Request();
		foreach ( $data as $key => $value ) {
			$request->set_param( $key, $value );
		}
		return ( new TestableSettingsApi() )->update_settings_response( $request );
	}

	public function test_partial_updates_preserve_unrelated_and_unavailable_values() {
		$settings = array_merge(
			Reader::get_default_settings(),
			[
				'where_to_display'      => [ 'post', 'event' ],
				'default_reader_theme'  => 'dark',
				'reader_resume_enabled' => true,
				'custom_css'            => '.reader { color: red; }',
			]
		);
		\update_option( 'wpdfv_settings', $settings );
		$this->request( [ 'button_text' => 'Focus' ] );
		$stored = \get_option( 'wpdfv_settings' );
		$this->assertSame( 'dark', $stored['default_reader_theme'] );
		$this->assertTrue( $stored['reader_resume_enabled'] );
		$this->assertSame( '.reader { color: red; }', $stored['custom_css'] );
		$this->assertSame( [ 'post', 'event' ], $stored['where_to_display'] );

		$this->request( [ 'where_to_display' => [ 'page', 'unknown' ] ] );
		$this->assertSame( [ 'page', 'event' ], \get_option( 'wpdfv_settings' )['where_to_display'] );
	}

	public function test_stale_change_conflicts_without_losing_other_settings() {
		\update_option( 'wpdfv_settings', Reader::get_default_settings() );
		$this->request( [ 'default_reader_theme' => 'dark' ] );
		$response = $this->request(
			[
				'default_reader_theme' => 'sepia',
				'_wpdfv_original'      => [ 'default_reader_theme' => 'light' ],
			]
		);
		$this->assertInstanceOf( \WP_Error::class, $response );
		$this->assertSame( 'wpdfv_settings_conflict', $response->get_error_code() );
		$this->assertSame( 'dark', \get_option( 'wpdfv_settings' )['default_reader_theme'] );

		$this->request(
			[
				'button_text'     => 'Focus',
				'_wpdfv_original' => [ 'button_text' => Reader::get_default_button_text() ],
			]
		);
		$this->assertSame( 'dark', \get_option( 'wpdfv_settings' )['default_reader_theme'] );
	}

	public function test_overlapping_save_is_rejected_and_can_be_retried() {
		\update_option( 'wpdfv_settings', Reader::get_default_settings() );
		$overlap                                    = null;
		$GLOBALS['wpdfv_test_before_option_update'] = function () use ( &$overlap ) {
			$overlap = $this->request( [ 'button_text' => 'Second' ] );
		};
		$this->request( [ 'default_reader_theme' => 'dark' ] );
		$this->assertInstanceOf( \WP_Error::class, $overlap );
		$this->assertSame( 'wpdfv_settings_busy', $overlap->get_error_code() );
		$this->request( [ 'button_text' => 'Second' ] );
		$this->assertSame( 'dark', \get_option( 'wpdfv_settings' )['default_reader_theme'] );
		$this->assertSame( 'Second', \get_option( 'wpdfv_settings' )['button_text'] );
	}

	public function test_legacy_migration_and_settings_save_share_lock() {
		\update_option( 'wpdfv_settings', [ 'display_location' => 'disable' ] );
		\update_option( 'wpdfv_version', '1.6.0' );
		$overlap                                    = null;
		$GLOBALS['wpdfv_test_before_option_update'] = function () use ( &$overlap ) {
			$overlap = $this->request( [ 'button_text' => 'Saved after upgrade' ] );
		};
		( new Upgrades() )->process_automatic_upgrades();
		$this->assertSame( 'wpdfv_settings_busy', $overlap->get_error_code() );
		$this->assertSame( WPDFV_VERSION, \get_option( 'wpdfv_version' ) );
		$this->request( [ 'button_text' => 'Saved after upgrade' ] );
		$this->assertSame( 'Saved after upgrade', \get_option( 'wpdfv_settings' )['button_text'] );
	}

	public function test_current_version_skips_lock_and_cache_refresh() {
		\update_option( 'wpdfv_version', WPDFV_VERSION );
		( new Upgrades() )->process_automatic_upgrades();
		$this->assertSame( [], $GLOBALS['wpdfv_test_cache_deletes'] );
		$this->assertFalse( $GLOBALS['wpdfv_test_settings_lock'] );
	}

	public function test_legacy_migration_retries_after_overlapping_save() {
		\update_option( 'wpdfv_settings', [ 'display_location' => 'disable' ] );
		\update_option( 'wpdfv_version', '1.6.0' );
		$GLOBALS['wpdfv_test_before_option_update'] = function () {
			( new Upgrades() )->process_automatic_upgrades();
		};
		$this->request( [ 'button_text' => 'Saved first' ] );
		$this->assertSame( '1.6.0', \get_option( 'wpdfv_version' ) );
		( new Upgrades() )->process_automatic_upgrades();
		$this->assertSame( WPDFV_VERSION, \get_option( 'wpdfv_version' ) );
		$this->assertSame( 'Saved first', \get_option( 'wpdfv_settings' )['button_text'] );
	}

	public function test_restricted_css_does_not_cause_conflict_or_change() {
		$settings               = Reader::get_default_settings();
		$settings['custom_css'] = '.reader { color: red; }';
		\update_option( 'wpdfv_settings', $settings );
		$GLOBALS['wpdfv_test_user_caps']['edit_css'] = false;
		$result                                      = $this->request(
			[
				'button_text'     => 'Focus',
				'custom_css'      => '.reader { color: blue; }',
				'_wpdfv_original' => [ 'custom_css' => '' ],
			]
		);
		$this->assertInstanceOf( \WP_REST_Response::class, $result );
		$this->assertSame( '.reader { color: red; }', \get_option( 'wpdfv_settings' )['custom_css'] );
		$this->assertSame( 'Focus', \get_option( 'wpdfv_settings' )['button_text'] );
	}

	public function test_non_scalar_label_is_rejected_without_warnings() {
		$result = $this->request( [ 'button_text' => [ 'invalid' ] ] );
		$this->assertInstanceOf( \WP_Error::class, $result );
		$this->assertSame( 'wpdfv_invalid_label', $result->get_error_code() );
	}

	public function test_failed_write_returns_error_and_retry_succeeds() {
		\update_option( 'wpdfv_settings', Reader::get_default_settings() );
		$GLOBALS['wpdfv_test_failed_options'] = [ 'wpdfv_settings' ];
		$result                               = $this->request( [ 'button_text' => 'Focus' ] );
		$this->assertInstanceOf( \WP_Error::class, $result );
		$this->assertSame( 'wpdfv_settings_save_failed', $result->get_error_code() );
		$GLOBALS['wpdfv_test_failed_options'] = [];
		$this->request( [ 'button_text' => 'Focus' ] );
		$this->assertSame( 'Focus', \get_option( 'wpdfv_settings' )['button_text'] );
	}

	public function test_unchanged_value_is_not_treated_as_write_failure() {
		$settings = Reader::get_default_settings();
		\update_option( 'wpdfv_settings', $settings );
		$GLOBALS['wpdfv_test_failed_options'] = [ 'wpdfv_settings' ];
		$result                               = $this->request( [ 'button_text' => $settings['button_text'] ] );
		$this->assertInstanceOf( \WP_REST_Response::class, $result );
	}

	public function test_failed_upgrade_keeps_old_version_for_retry() {
		\update_option( 'wpdfv_version', '1.6.0' );
		\update_option( 'wpdfv_settings', [ 'display_location' => 'disable' ] );
		$GLOBALS['wpdfv_test_failed_options'] = [ 'wpdfv_settings' ];
		( new Upgrades() )->process_automatic_upgrades();
		$this->assertSame( '1.6.0', \get_option( 'wpdfv_version' ) );
		$this->assertNotSame( '', \get_option( 'wpdfv_upgrade_error', '' ) );
		$GLOBALS['wpdfv_test_failed_options'] = [];
		( new Upgrades() )->process_automatic_upgrades();
		$this->assertSame( WPDFV_VERSION, \get_option( 'wpdfv_version' ) );
		$this->assertSame( 'manual_only', \get_option( 'wpdfv_settings' )['display_location'] );
	}

	public function test_failed_version_checkpoint_is_reported_and_retried() {
		\update_option( 'wpdfv_version', '1.6.0' );
		\update_option( 'wpdfv_settings', [ 'display_location' => 'disable' ] );
		$GLOBALS['wpdfv_test_failed_options'] = [ 'wpdfv_version' ];
		( new Upgrades() )->process_automatic_upgrades();
		$this->assertSame( '1.6.0', \get_option( 'wpdfv_version' ) );
		$this->assertNotSame( '', \get_option( 'wpdfv_upgrade_error', '' ) );
		$GLOBALS['wpdfv_test_failed_options'] = [];
		( new Upgrades() )->process_automatic_upgrades();
		$this->assertSame( WPDFV_VERSION, \get_option( 'wpdfv_version' ) );
	}

	public function test_fresh_install_inherits_current_locale_and_custom_labels_remain() {
		$GLOBALS['wpdfv_test_translations']['Read in Reader Mode'] = 'Locale A';
		( new Plugin() )->activate();
		$this->assertArrayNotHasKey( 'button_text', \get_option( 'wpdfv_settings' ) );
		$GLOBALS['wpdfv_test_translations']['Read in Reader Mode'] = 'Locale B';
		Reader::invalidate_request_cache();
		$this->assertSame( 'Locale B', Reader::get_settings()['button_text'] );
		$this->request( Reader::get_settings() );
		$this->assertArrayNotHasKey( 'button_text', \get_option( 'wpdfv_settings' ) );
		$this->request( [ 'button_text' => 'Custom' ] );
		$GLOBALS['wpdfv_test_translations']['Read in Reader Mode'] = 'Locale C';
		Reader::invalidate_request_cache();
		$this->assertSame( 'Custom', Reader::get_settings()['button_text'] );
	}
}
