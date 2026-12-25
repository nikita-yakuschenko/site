import importlib.machinery
import importlib.util
from pathlib import Path
import unittest

loader = importlib.machinery.SourceFileLoader('site_release', str(Path(__file__).with_name('avgst-site-release')))
spec = importlib.util.spec_from_loader(loader.name, loader)
release = importlib.util.module_from_spec(spec)
loader.exec_module(release)


class ReadinessPolicy(unittest.TestCase):
    def response(self, **changes):
        result = {'health': {'status': 'ok'}, 'ready': {'status': 'ready'}}
        for endpoint, values in changes.items():
            result[endpoint].update(values)
        return result

    def test_healthy_statuses_pass(self):
        self.assertTrue(release.matches_readiness(self.response()))

    def test_failed_dependency_or_liveness_cannot_pass(self):
        self.assertFalse(release.matches_readiness(self.response(ready={'status': 'not-ready'})))
        self.assertFalse(release.matches_readiness(self.response(health={'status': 'not-ok'})))

    def test_liveness_needs_only_the_process_status(self):
        self.assertTrue(release.is_alive({'status': 'ok', 'uptimeSeconds': 3}))
        self.assertFalse(release.is_alive({'status': 'not-ok'}))
        self.assertFalse(release.is_alive({}))


class RollbackPolicy(unittest.TestCase):
    def test_readiness_failures_alone_do_not_roll_back(self):
        self.assertFalse(release.should_rollback(0))
        self.assertFalse(release.should_rollback(release.ROLLBACK_LIVENESS_FAILURES - 1))

    def test_ten_consecutive_liveness_failures_roll_back(self):
        self.assertTrue(release.should_rollback(release.ROLLBACK_LIVENESS_FAILURES))

    def test_probe_window_is_hard_capped(self):
        self.assertEqual(release.PROBE_TIMEOUT_SECONDS, 3)


if __name__ == '__main__':
    unittest.main()
